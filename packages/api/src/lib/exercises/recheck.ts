import { z } from "zod";

import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type { SaveExercise } from "../../schemas/exercise";
import type { Transaction } from "../idempotency";
import type { LoadedExercise } from "./store";
import { enqueueTestRunBatch } from "../runner-client";
import { HAND_IN } from "./results";

const day = z.coerce.date().nullable().catch(null).default(null);

/** The first of a family of copies, so that batches can be compared later. */
export const originOf = (exercise: unknown, id: string): string =>
  z.object({ originId: z.string() }).safeParse(exercise).data?.originId ?? id;

/** Kept beside the exercise, and never sent by the page that edits it. */
const recheckSchema = z.object({
  /** Since then older results may be wrong. */
  testsChangedAt: day,
  /** Set while the hand-ins run again. */
  runAgainAt: day,
});
export type Recheck = z.infer<typeof recheckSchema>;

type Reader = Pick<Db, "assignmentConfig" | "submissionTestRun"> | Transaction;

export async function readRecheck(
  db: Reader,
  exerciseId: string,
): Promise<Recheck> {
  const row = await db.assignmentConfig.findUnique({
    where: { assignmentId: exerciseId },
    select: { exercise: true },
  });
  return recheckSchema.parse(row?.exercise ?? {});
}

/** Whether an answer could be judged differently now. */
export function changesResults(
  before: LoadedExercise,
  { exercise, tests }: Pick<SaveExercise, "exercise" | "tests">,
) {
  const judged = (
    { kind, compare, readWith, seconds, memoryMb, signature }: typeof exercise,
    list: typeof tests,
  ) =>
    JSON.stringify([
      kind,
      [compare.by, compare.tolerance ?? null, compare.anyOrder ?? false],
      readWith,
      seconds,
      memoryMb,
      signature,
      list.map(({ input, expected, isHidden, points }) => [
        input,
        expected,
        isHidden,
        points,
      ]),
    ]);
  return judged(before.exercise, before.tests) !== judged(exercise, tests);
}

const outdated = (exerciseId: string, { testsChangedAt }: Recheck) =>
  ({
    assignmentId: exerciseId,
    trigger: HAND_IN,
    OR: [
      { status: "ERROR" },
      ...(testsChangedAt
        ? [
            {
              status: { in: ["PASSED" as const, "FAILED" as const] },
              completedAt: { lt: testsChangedAt },
            },
          ]
        : []),
    ],
  }) satisfies Prisma.SubmissionTestRunWhereInput;

/** Hand-ins that were never checked, or against tests of before. */
export async function countOutdated(
  db: Reader,
  exerciseId: string,
  recheck: Recheck,
) {
  const where = outdated(exerciseId, recheck);
  const [count, neverRan] = await Promise.all([
    db.submissionTestRun.count({ where }),
    db.submissionTestRun.count({
      where: { ...where, OR: [{ status: "ERROR" }] },
    }),
  ]);
  return { count, neverRan };
}

/** Whether older hand-ins of this student still have to run again. */
export async function hasOutdated(
  tx: Transaction,
  submissionId: string,
  testsChangedAt: Date | null,
) {
  if (!testsChangedAt) return false;
  const count = await tx.submissionTestRun.count({
    where: {
      submissionId,
      trigger: HAND_IN,
      OR: [
        { status: { in: ["QUEUED", "RUNNING"] } },
        {
          status: { in: ["PASSED", "FAILED"] },
          completedAt: { lt: testsChangedAt },
        },
      ],
    },
  });
  return count > 0;
}

export const setRunAgain = (db: Db, exerciseId: string, at: Date | null) =>
  db.$executeRaw`
    update "AssignmentConfig" set exercise = jsonb_set(
      exercise, '{runAgainAt}', ${JSON.stringify(at)}::jsonb
    ) where "assignmentId" = ${exerciseId} and exercise is not null`;

/** Few at a time, so that whoever hands in meanwhile hardly waits. */
const AT_ONCE = 12;

/**
 * Sends the next few on their way. Which ones are left is read from the runs
 * themselves, so this can stop and start again at any point.
 */
export async function runSomeAgain(
  db: Db,
  exerciseId: string,
  startedAt: Date,
): Promise<{ isDone: boolean }> {
  const recheck = await readRecheck(db, exerciseId);
  // Changed once more, or started once more: that one goes on.
  if (recheck.runAgainAt?.getTime() !== startedAt.getTime())
    return { isDone: true };
  const waiting = await db.submissionTestRun.count({
    where: {
      assignmentId: exerciseId,
      trigger: HAND_IN,
      status: { in: ["QUEUED", "RUNNING"] },
      completedAt: { lt: startedAt },
    },
  });
  const next =
    waiting >= AT_ONCE / 2
      ? []
      : await db.submissionTestRun.findMany({
          where: {
            ...outdated(exerciseId, recheck),
            completedAt: { lt: startedAt },
          },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          take: AT_ONCE - waiting,
          select: { id: true },
        });
  const ids = next.map(({ id }) => id);
  if (ids.length > 0) {
    await db.submissionTestRun.updateMany({
      where: { id: { in: ids }, status: { in: ["PASSED", "FAILED", "ERROR"] } },
      // `completedAt` stays: it tells these from hand-ins that are new.
      data: { status: "QUEUED", startedAt: null, errorMessage: null },
    });
    await enqueueTestRunBatch(ids);
  }
  if (ids.length > 0 || waiting > 0) return { isDone: false };
  await setRunAgain(db, exerciseId, null);
  return { isDone: true };
}
