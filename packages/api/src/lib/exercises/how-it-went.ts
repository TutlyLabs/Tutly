import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import type { RunOutcome } from "@tutly/utils/code-run";
import { isLanguage } from "@tutly/utils/code-run";
import { findSimilarCode } from "@tutly/utils/similar-code";

import type { TRPCContext } from "../../trpc";
import type { ReportScope } from "../reports/people";
import type { LoadedExercise } from "./store";
import { numbersOf } from "../class-numbers";
import { enrolledIn } from "../reports/people";
import { openExercise } from "./access";
import { starterOf } from "./build-run";
import { countOutdated, readRecheck } from "./recheck";
import { HAND_IN } from "./results";
import { draftKey } from "./saved-code";

/** Whoever runs the course sees everybody, a mentor the own group. */
export async function openResults(ctx: TRPCContext, exerciseId: string) {
  const { user, isStaff, courseId } = await openExercise(ctx, exerciseId);
  if (courseId && isStaff) return { user, scope: { courseId }, canEdit: true };
  if (courseId) {
    const scope = { courseId, mentorUsername: user.username };
    const [own] = await ctx.db.enrolledUsers.findMany({
      where: scope,
      select: { id: true },
      take: 1,
    });
    if (own) return { user, scope, canEdit: false };
  }
  throw new TRPCError({
    code: "FORBIDDEN",
    message: "Only teachers of this course can see this.",
  });
}

export interface StudentRow {
  id: string;
  username: string;
  name: string;
  image: string | null;
  handIns: number;
  lastAt: Date | null;
  isWaiting: boolean;
  /** The hand-in that counts. */
  runId: string | null;
  passed: number | null;
  total: number | null;
  score: number | null;
  maxScore: number | null;
  /** They have begun, but handed in nothing yet. */
  savedAt: Date | null;
}

/** Every student in the order of the roll numbers, also without a hand-in. */
export const readStudents = (
  db: Db,
  exerciseId: string,
  scope: ReportScope,
): Promise<StudentRow[]> =>
  db.$queryRaw<StudentRow[]>`
    with runs as (
      select r."submissionId", count(*)::int as count,
        max(r."createdAt") as "lastAt",
        bool_or(r.status in ('QUEUED', 'RUNNING')) as "isWaiting"
      from "SubmissionTestRun" r
      where r."assignmentId" = ${exerciseId} and r.trigger = ${HAND_IN}
      group by r."submissionId"
    )
    select distinct on (u.username) u.id, u.username, u.name, u.image,
      coalesce(runs.count, 0) as "handIns", runs."lastAt",
      coalesce(runs."isWaiting", false) as "isWaiting",
      best.id as "runId",
      best."visiblePassed" + best."hiddenPassed" as passed,
      best."visibleTotal" + best."hiddenTotal" as total,
      best.score, best."maxScore",
      draft."updatedAt" as "savedAt"
    from "EnrolledUsers" e
    join "User" u on u.username = e.username and u.role = 'STUDENT'
    left join submission s
      on s."enrolledUserId" = e.id and s."attachmentId" = ${exerciseId}
    left join runs on runs."submissionId" = s.id
    left join "Point" p on p."submissionId" = s.id and p.category = 'TESTS'
    left join "SubmissionTestRun" best on best.id = p."testRunId"
    left join "PlaygroundDraft" draft
      on draft."userId" = u.id and draft.key = ${draftKey(exerciseId)}
    where ${enrolledIn(scope)}
    order by u.username, runs.count desc nulls last`;

const INPUT_LENGTH = 60;

/** One line of an input, enough to know which one it is. */
function beginningOf(input: string) {
  const line = input.trim().replace(/\s+/g, " ");
  return line.length > INPUT_LENGTH
    ? `${line.slice(0, INPUT_LENGTH).trimEnd()} …`
    : line;
}

/** Which tests the counted hand-ins fail, most students first. */
async function readFailing(
  db: Db,
  { exercise, tests }: LoadedExercise,
  runIds: string[],
) {
  if (runIds.length === 0) return { failing: [], doNotStart: 0 };
  const [rows, [none]] = await Promise.all([
    db.$queryRaw<{ id: string; outcome: RunOutcome; count: number }[]>`
      select test->>'id' as id, test->>'outcome' as outcome,
        count(*)::int as count
      from "SubmissionTestRun" r
      cross join lateral
        jsonb_array_elements(r."outputSummary"->'results') test
      where r.id = any(${runIds}::text[])
        and test->>'outcome' not in ('PASSED', 'NOT_RUN')
      group by 1, 2 order by 3 desc`,
    db.$queryRaw<{ count: number }[]>`
      select count(*)::int as count from "SubmissionTestRun" r
      where r.id = any(${runIds}::text[]) and not exists (
        select 1 from jsonb_array_elements(r."outputSummary"->'results') test
        where test->>'outcome' <> 'NOT_RUN'
      )`,
  ]);
  const failing = tests
    .map(({ id, isHidden, input, hint }, index) => {
      const own = rows.filter((row) => row.id === id);
      return {
        id,
        number: index + 1,
        isHidden,
        students: own.reduce((sum, { count }) => sum + count, 0),
        /** How it ends for most of them. */
        outcome: own[0]?.outcome ?? null,
        input: exercise.kind === "SQL" ? "" : beginningOf(input),
        hint,
      };
    })
    .filter(({ students }) => students > 0)
    .sort((a, b) => b.students - a.students || a.number - b.number);
  return { failing, doNotStart: none?.count ?? 0 };
}

export async function howItWent(
  db: Db,
  exercise: LoadedExercise,
  { scope, canEdit }: { scope: ReportScope; canEdit: boolean },
) {
  const [course, numbers, students, recheck] = await Promise.all([
    db.course.findUniqueOrThrow({
      where: { id: scope.courseId },
      select: { id: true, title: true },
    }),
    numbersOf(db, scope.courseId),
    readStudents(db, exercise.id, scope),
    readRecheck(db, exercise.id),
  ]);
  const { failing, doNotStart } = await readFailing(
    db,
    exercise,
    students.flatMap(({ runId }) => runId ?? []),
  );
  return {
    id: exercise.id,
    title: exercise.title,
    kind: exercise.exercise.kind,
    course,
    classId: exercise.classId,
    classNumber: (exercise.classId && numbers.get(exercise.classId)) || null,
    dueDate: exercise.dueDate,
    isOnlyPractice: exercise.isOnlyPractice,
    tests: exercise.tests.length,
    points: exercise.tests.reduce((sum, { points }) => sum + points, 0),
    canEdit,
    students,
    failing,
    doNotStart,
    /** Hand-ins whose points come from tests that were changed since. */
    outdated: {
      ...(canEdit
        ? await countOutdated(db, exercise.id, recheck)
        : { count: 0, neverRan: 0 }),
      isRunning: canEdit && recheck.runAgainAt !== null,
    },
  };
}

/** So much older work is compared, the newest first. */
const MOST_BATCHES = 6;

/** The same exercise in other batches of this teacher. */
const inOtherBatches = async (
  db: Db,
  { id, originId }: LoadedExercise,
  userId: string,
) => {
  const own = {
    OR: [{ createdById: userId }, { courseAdmins: { some: { id: userId } } }],
  };
  const rows = await db.attachment.findMany({
    where: {
      id: { not: id },
      submissionMode: "CODE",
      partOfId: null,
      course: own,
      OR: [
        { id: originId },
        {
          workspaceConfig: {
            exercise: { path: ["originId"], equals: originId },
          },
        },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: MOST_BATCHES,
    select: { id: true, course: { select: { id: true, title: true } } },
  });
  return rows.flatMap(({ id, course }) => (course ? [{ id, course }] : []));
};

/**
 * Groups of students whose counted hand-ins are nearly the same. Older batches
 * only show where somebody of this one is in the group.
 */
export async function readSimilar(
  db: Db,
  exercise: LoadedExercise,
  {
    scope,
    canEdit,
    user,
  }: { scope: ReportScope; canEdit: boolean; user: { id: string } },
) {
  const batches = canEdit ? await inOtherBatches(db, exercise, user.id) : [];
  const lists = await Promise.all([
    readStudents(db, exercise.id, scope).then((students) => ({
      exerciseId: exercise.id,
      batch: null,
      students,
    })),
    ...batches.map(async ({ id, course }) => ({
      exerciseId: id,
      batch: course.title,
      students: await readStudents(db, id, { courseId: course.id }),
    })),
  ]);
  const byRun = new Map(
    lists.flatMap(({ students, ...place }) =>
      students.flatMap(({ runId, id, username, name, image }) =>
        runId
          ? [
              [
                runId,
                { id, username, name, image, attemptId: runId, ...place },
              ] as const,
            ]
          : [],
      ),
    ),
  );
  const written = await db.$queryRaw<
    { id: string; language: string; code: string }[]
  >`
    select r.id, r."outputSummary"->>'language' as language,
      r."outputSummary"->>'code' as code
    from "SubmissionTestRun" r where r.id = any(${[...byRun.keys()]}::text[])
    order by r.id`;
  const groups = findSimilarCode(
    written.flatMap(({ language, ...row }) =>
      isLanguage(language) ? [{ ...row, language }] : [],
    ),
    Object.fromEntries(
      exercise.exercise.languages.map((language) => [
        language,
        starterOf(exercise.exercise, language),
      ]),
    ),
  );
  return groups
    .map(({ ids, ...group }) => ({
      ...group,
      students: ids.map((runId) => byRun.get(runId)!),
    }))
    .filter(({ students }) => students.some(({ batch }) => batch === null));
}
