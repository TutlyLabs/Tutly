import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import type { Mark } from "@tutly/utils/papers";
import { isOver } from "@tutly/utils/papers";

import type { TRPCContext } from "../../trpc";
import type { OpenedExercise } from "../exercises/access";
import type { Sitting } from "./sitting";
import { requireUser } from "../authorization";
import { bestOf, handInSaved, lockOf } from "../exercises/hand-in";
import { copyExercise } from "../exercises/store";
import { withLock } from "../idempotency";
import { enqueueTestRunBatch } from "../runner-client";
import {
  requireTestToManage,
  requireTestToWatch,
  requireTestToWrite,
} from "./access";
import { findSitting } from "./sitting";

const notFound = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Exercise not found" });

/**
 * Who may open an exercise that belongs to a test. A student only while writing
 * that test, and again once the teacher shows the answers.
 */
export async function sittingForExercise(
  ctx: TRPCContext,
  exercise: { id: string; partOfId: string },
): Promise<OpenedExercise> {
  const user = requireUser(ctx);
  const { partOfId: testId } = exercise;
  const now = new Date();

  if (user.role !== "STUDENT") {
    const { test, mentor } = await requireTestToWatch(ctx, testId);
    // Nobody but the teachers sees the questions before the end.
    if (mentor && (!test.closesAt || test.closesAt > now)) throw notFound();
    return {
      user,
      courseId: test.courseId,
      isStaff: !mentor,
      enrollment: null,
      endsAt: null,
      isClosed: mentor !== null,
      results: mentor ? "none" : "all",
    };
  }

  const { test, enrolment } = await requireTestToWrite(ctx, testId);
  const own = await findSitting(ctx.db, testId, user.username);
  if (!own?.sitting.drawn.some((item) => item.exercise === exercise.id))
    throw notFound();
  const isWriting = !own.isHandedIn && !isOver(own.endsAt, now);
  if (!isWriting && !test.paper.answersShownAt) throw notFound();
  return {
    user,
    courseId: test.courseId,
    isStaff: false,
    enrollment: enrolment,
    endsAt: isWriting ? own.endsAt : own.handedInAt,
    isClosed: !isWriting,
    results: isWriting ? test.paper.exerciseResults : "all",
  };
}

/** A copy that belongs to the test. Work on the original stays apart. */
export async function addExercise(
  ctx: TRPCContext,
  input: { testId: string; exerciseId: string },
  requireOriginal: (exerciseId: string) => Promise<{ isStaff: boolean }>,
): Promise<{ id: string; title: string }> {
  const { testId, exerciseId } = input;
  await requireTestToManage(ctx, testId);
  const { isStaff } = await requireOriginal(exerciseId);
  if (!isStaff) throw notFound();
  return ctx.db.$transaction(
    async (tx) => {
      const { id } = await copyExercise(tx, exerciseId, { partOfId: testId });
      return tx.attachment.findUniqueOrThrow({
        where: { id },
        select: { id: true, title: true },
      });
    },
    { timeout: 30_000 },
  );
}

interface Finished {
  sitting: Pick<Sitting, "drawn" | "marks">;
  enrolledUserId: string;
  userId: string;
}

/**
 * Hands in the code that was saved last. Safe to repeat: the same code is never
 * handed in twice. Whoever was let back in can have several, and the best counts.
 */
export async function finishExercises(
  db: Db,
  rows: {
    sitting: unknown;
    enrolledUserId: string;
    enrolledUser: { user: { id: string } };
  }[],
) {
  const open = rows.flatMap(({ enrolledUserId, enrolledUser, ...row }) => {
    const sitting = row.sitting as Sitting | null;
    if (!sitting || sitting.marks) return [];
    return sitting.drawn.flatMap(({ exercise }) =>
      exercise
        ? [
            {
              enrolledUserId,
              userId: enrolledUser.user.id,
              exerciseId: exercise,
            },
          ]
        : [],
    );
  });
  const runIds: string[] = [];
  for (let from = 0; from < open.length; from += 5) {
    const finished = await Promise.all(
      open
        .slice(from, from + 5)
        .map((work) =>
          withLock(db, lockOf(work.exerciseId, work.enrolledUserId), (tx) =>
            handInSaved(tx, work),
          ),
        ),
    );
    runIds.push(...finished.flatMap((result) => result?.runId ?? []));
  }
  if (runIds.length > 0) void enqueueTestRunBatch(runIds);
}

export interface ExerciseMark {
  /** `null`: it could not be run, so a person decides. */
  share: number | null;
  isWaiting: boolean;
}

/** How far every student of `done` got, by enrolment and exercise. */
export async function exerciseMarks(
  db: Db,
  done: Finished[],
): Promise<(enrolledUserId: string, exerciseId: string) => ExerciseMark> {
  const exerciseIds = [
    ...new Set(
      done.flatMap(({ sitting }) =>
        sitting.drawn.flatMap(({ exercise }) => exercise ?? []),
      ),
    ),
  ];
  const nothing: ExerciseMark = { share: 0, isWaiting: false };
  if (exerciseIds.length === 0) return () => nothing;

  const work = await db.submission.findMany({
    where: {
      attachmentId: { in: exerciseIds },
      enrolledUserId: { in: done.map(({ enrolledUserId }) => enrolledUserId) },
    },
    select: { id: true, attachmentId: true, enrolledUserId: true },
  });
  const marks = new Map<string, ExerciseMark>();
  for (const { id, attachmentId, enrolledUserId } of work) {
    const { score, maxScore, waiting } = await bestOf(db, id);
    marks.set(`${enrolledUserId}:${attachmentId}`, {
      share: maxScore ? score / maxScore : null,
      isWaiting: waiting,
    });
  }
  return (enrolledUserId, exerciseId) =>
    marks.get(`${enrolledUserId}:${exerciseId}`) ?? nothing;
}

export const markExercise = ({ share }: ExerciseMark, points: number): Mark =>
  share === null ? null : Math.round(points * share);
