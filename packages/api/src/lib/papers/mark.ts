import type { Db } from "@tutly/db";
import type { Mark, QuestionContent } from "@tutly/utils/papers";
import { Prisma } from "@tutly/db/client";
import { GRACE_SECONDS, markAnswer, totalOf } from "@tutly/utils/papers";

import type { StoredPaper } from "../../schemas/papers";
import type { ExerciseMark } from "./exercises";
import type { Sitting, SittingMarks, Work } from "./sitting";
import { readPaper } from "../../schemas/papers";
import { exerciseMarks, finishExercises, markExercise } from "./exercises";
import { loadForTest } from "./questions";
import { entryOf, sqlJson, sqlTime, withEntries } from "./sitting";
import { publishTotals } from "./totals";

export function countMarks(
  { drawn, byHand = {} }: Pick<Sitting, "drawn" | "byHand">,
  answers: Work["answers"],
  questions: ReadonlyMap<string, QuestionContent>,
  severalRight: StoredPaper["severalRight"],
  exerciseOf: (exerciseId: string) => ExerciseMark,
  now: Date,
): SittingMarks {
  let isWaiting = false as boolean;
  const points = drawn.map((item, index): Mark => {
    const number = String(index + 1);
    const given = byHand[number];
    if (given) return given.points;
    if (item.exercise) {
      const mark = exerciseOf(item.exercise);
      if (!mark.isWaiting) return markExercise(mark, item.points);
      isWaiting = true;
      return null;
    }
    const question = item.question && questions.get(item.question);
    if (!question) return null;
    return markAnswer(question, item, answers[number], severalRight);
  });
  return {
    points,
    total: totalOf(points),
    max: drawn.reduce((sum, item) => sum + item.points, 0),
    at: now.toISOString(),
    ...(isWaiting && { isWaiting }),
  };
}

const AT_ONCE = 50;

const loadToMark = (db: Db, testId: string, ids: string[]) =>
  db.submission.findMany({
    where: { id: { in: ids }, attachmentId: testId },
    select: {
      id: true,
      data: true,
      sitting: true,
      enrolledUserId: true,
      enrolledUser: { select: { user: { select: { id: true } } } },
    },
  });

/** Counts without storing anything. */
async function evaluate(
  db: Db,
  paper: Pick<StoredPaper, "corrections" | "severalRight">,
  rows: Awaited<ReturnType<typeof loadToMark>>,
) {
  const sittings = rows.flatMap(({ id, data, sitting, ...row }) =>
    sitting
      ? [
          {
            id,
            enrolledUserId: row.enrolledUserId,
            userId: row.enrolledUser.user.id,
            answers: (data as Partial<Work> | null)?.answers ?? {},
            sitting: sitting as unknown as Sitting,
          },
        ]
      : [],
  );
  const asked = sittings.flatMap(({ sitting }) =>
    sitting.drawn.flatMap((item) => item.question ?? []),
  );
  const questions = await loadForTest(db, paper, [...new Set(asked)]);
  const exerciseOf = await exerciseMarks(db, sittings);
  const now = new Date();
  return sittings.map(({ id, answers, sitting, enrolledUserId }) => ({
    id,
    answers,
    before: sitting.marks ?? null,
    marks: countMarks(
      sitting,
      answers,
      questions,
      paper.severalRight,
      (exerciseId) => exerciseOf(enrolledUserId, exerciseId),
      now,
    ),
  }));
}

function* parts(ids: string[]) {
  for (let from = 0; from < ids.length; from += AT_ONCE)
    yield ids.slice(from, from + AT_ONCE);
}

const loadPaper = async (db: Db, testId: string) =>
  readPaper(
    (
      await db.attachment.findUniqueOrThrow({
        where: { id: testId },
        select: { paper: true },
      })
    ).paper,
  );

/** Counts the marks again from what was written. Safe to repeat. */
export async function markSittings(
  db: Db,
  testId: string,
  ids: string[],
): Promise<void> {
  if (ids.length === 0) return;
  const paper = await loadPaper(db, testId);
  for (const some of parts(ids)) {
    const rows = await loadToMark(db, testId, some);
    await finishExercises(db, rows);
    const marked = (await evaluate(db, paper, rows)).map(
      ({ id, answers, marks }) => ({ id, answers, marks }),
    );
    if (marked.length === 0) continue;
    // Not a new activity of the student, so "updatedAt" stays. Whoever put in
    // other answers meanwhile counts them, and must not be overwritten.
    await db.$executeRaw`
      update submission s
      set sitting = s.sitting || jsonb_build_object('marks', m.marks)
      from jsonb_to_recordset(${sqlJson(marked)}) as m(id text, answers jsonb, marks jsonb)
      where s.id = m.id
        and coalesce(s.data->'answers', '{}'::jsonb) = m.answers`;
    if (paper.marksShownAt)
      await publishTotals(
        db,
        testId,
        marked.map(({ id }) => id),
      );
  }
}

export interface Changed {
  /** Students whose total changes, and by how much, the largest group first. */
  groups: { by: number; students: number }[];
  students: number;
}

/** What counting again would change, with other right answers if given. */
export async function previewMarks(
  db: Db,
  testId: string,
  corrections?: StoredPaper["corrections"],
): Promise<Changed> {
  const stored = await loadPaper(db, testId);
  const paper = corrections ? { ...stored, corrections } : stored;
  const done = await db.submission.findMany({
    where: { attachmentId: testId, status: "SUBMITTED" },
    select: { id: true },
  });
  const byChange = new Map<number, number>();
  for (const some of parts(done.map(({ id }) => id))) {
    const rows = await loadToMark(db, testId, some);
    for (const { before, marks } of await evaluate(db, paper, rows)) {
      // Also for tests with texts nobody has read yet.
      const sum = (points: Mark[] = []) =>
        points.reduce<number>((total, mark) => total + (mark ?? 0), 0);
      const by = sum(marks.points) - sum(before?.points);
      if (by !== 0) byChange.set(by, (byChange.get(by) ?? 0) + 1);
    }
  }
  const groups = [...byChange]
    .map(([by, students]) => ({ by, students }))
    .sort((a, b) => b.students - a.students || b.by - a.by);
  return {
    groups,
    students: groups.reduce((sum, { students }) => sum + students, 0),
  };
}

const DAY_MS = 24 * 60 * 60_000;

interface Scope {
  testId?: string;
  now?: Date;
}

/** One test, or every test that closed a short time ago. */
const inScope = ({ testId, now = new Date() }: Scope) =>
  testId
    ? Prisma.sql`a.id = ${testId}`
    : Prisma.sql`a."dueDate" > ${sqlTime(new Date(now.getTime() - 3 * DAY_MS))}`;

/** Hands in for everybody whose time is over. One quick statement. */
export async function closeOverdue(db: Db, scope: Scope = {}): Promise<number> {
  const { now = new Date() } = scope;
  const over = new Date(now.getTime() - GRACE_SECONDS * 1000);
  return db.$executeRaw`
    update submission s
    set status = 'SUBMITTED', "submissionDate" = s."editTime",
      sitting = ${withEntries([entryOf(now, "timeOver")])}
    from "Attachment" a
    where a.id = s."attachmentId" and a."attachmentType" = 'TEST'
      and ${inScope(scope)}
      and s.status = 'IN_PROGRESS' and s.sitting is not null
      and s."editTime" < ${sqlTime(over)}`;
}

/** Marks whoever is not marked yet, or waits for a check of their code. */
export async function markUnmarked(db: Db, scope: Scope = {}): Promise<void> {
  const unmarked = await db.$queryRaw<{ id: string; testId: string }[]>`
    select s.id, a.id as "testId" from submission s
    join "Attachment" a on a.id = s."attachmentId"
    where a."attachmentType" = 'TEST' and ${inScope(scope)}
      and s.status = 'SUBMITTED' and s.sitting is not null
      and (s.sitting->'marks' is null
        or s.sitting->'marks'->>'isWaiting' = 'true')`;
  const byTest = new Map<string, string[]>();
  for (const { id, testId } of unmarked)
    byTest.set(testId, [...(byTest.get(testId) ?? []), id]);
  for (const [testId, ids] of byTest) await markSittings(db, testId, ids);
}

/** Before anybody looks at results. */
export async function closeAndMark(db: Db, scope: Scope = {}): Promise<number> {
  const closed = await closeOverdue(db, scope);
  await markUnmarked(db, scope);
  return closed;
}
