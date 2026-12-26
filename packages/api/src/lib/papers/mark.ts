import type { Db } from "@tutly/db";
import type { Mark, QuestionContent } from "@tutly/utils/papers";
import { Prisma } from "@tutly/db/client";
import { GRACE_SECONDS, markAnswer, totalOf } from "@tutly/utils/papers";

import type { StoredPaper } from "../../schemas/papers";
import type { Sitting, SittingMarks, Work } from "./sitting";
import { readPaper } from "../../schemas/papers";
import { loadWithAnswers } from "./questions";
import { entryOf, sqlJson, sqlTime, withEntries } from "./sitting";
import { publishTotals } from "./totals";

export function countMarks(
  { drawn, byHand = {} }: Pick<Sitting, "drawn" | "byHand">,
  answers: Work["answers"],
  questions: ReadonlyMap<string, QuestionContent>,
  severalRight: StoredPaper["severalRight"],
  now: Date,
): SittingMarks {
  const points = drawn.map((item, index): Mark => {
    const number = String(index + 1);
    const given = byHand[number];
    if (given) return given.points;
    const question = item.question && questions.get(item.question);
    if (!question) return null;
    return markAnswer(question, item, answers[number], severalRight);
  });
  return {
    points,
    total: totalOf(points),
    max: drawn.reduce((sum, item) => sum + item.points, 0),
    at: now.toISOString(),
  };
}

const AT_ONCE = 50;

/** Counts the marks again from what was written. Safe to repeat. */
export async function markSittings(db: Db, ids: string[]): Promise<void> {
  for (let from = 0; from < ids.length; from += AT_ONCE) {
    const rows = await db.submission.findMany({
      where: { id: { in: ids.slice(from, from + AT_ONCE) } },
      select: {
        id: true,
        data: true,
        sitting: true,
        attachmentId: true,
        assignment: { select: { paper: true } },
      },
    });
    const papers = new Map<string, StoredPaper>();
    const sittings = rows.flatMap((row) => {
      const { id, data, sitting, attachmentId: testId, assignment } = row;
      if (!sitting) return [];
      const paper = papers.get(testId) ?? readPaper(assignment.paper);
      papers.set(testId, paper);
      return [
        {
          id,
          testId,
          answers: (data as Partial<Work> | null)?.answers ?? {},
          sitting: sitting as unknown as Sitting,
          severalRight: paper.severalRight,
        },
      ];
    });
    const asked = sittings.flatMap(({ sitting }) =>
      sitting.drawn.flatMap((item) => item.question ?? []),
    );
    const questions = await loadWithAnswers(db, [...new Set(asked)]);
    const now = new Date();
    const marked = sittings.map(({ id, answers, sitting, severalRight }) => ({
      id,
      marks: countMarks(sitting, answers, questions, severalRight, now),
    }));
    if (marked.length === 0) continue;
    // Not a new activity of the student, so "updatedAt" stays.
    await db.$executeRaw`
      update submission s
      set sitting = s.sitting || jsonb_build_object('marks', m.marks)
      from jsonb_to_recordset(${sqlJson(marked)}) as m(id text, marks jsonb)
      where s.id = m.id`;
    for (const [testId, { marksShownAt }] of papers) {
      const own = sittings.filter((sitting) => sitting.testId === testId);
      if (marksShownAt)
        await publishTotals(
          db,
          testId,
          own.map(({ id }) => id),
        );
    }
  }
}

const DAY_MS = 24 * 60 * 60_000;

/**
 * Hands in for everybody whose time is over, and marks what is not marked yet.
 * Runs every minute and before anybody looks at a test.
 */
export async function closeOverdue(
  db: Db,
  { testId, now = new Date() }: { testId?: string; now?: Date } = {},
): Promise<number> {
  const over = new Date(now.getTime() - GRACE_SECONDS * 1000);
  const recent = new Date(now.getTime() - 3 * DAY_MS);
  const scope = testId
    ? Prisma.sql`a.id = ${testId}`
    : Prisma.sql`a."dueDate" > ${sqlTime(recent)}`;

  const closed = await db.$queryRaw<{ id: string }[]>`
    update submission s
    set status = 'SUBMITTED', "submissionDate" = s."editTime",
      sitting = ${withEntries([entryOf(now, "timeOver")])}
    from "Attachment" a
    where a.id = s."attachmentId" and a."attachmentType" = 'TEST' and ${scope}
      and s.status = 'IN_PROGRESS' and s.sitting is not null
      and s."editTime" < ${sqlTime(over)}
    returning s.id`;
  const unmarked = await db.$queryRaw<{ id: string }[]>`
    select s.id from submission s
    join "Attachment" a on a.id = s."attachmentId"
    where a."attachmentType" = 'TEST' and ${scope}
      and s.status = 'SUBMITTED' and s.sitting is not null
      and s.sitting->'marks' is null`;
  await markSittings(
    db,
    unmarked.map(({ id }) => id),
  );
  return closed.length;
}
