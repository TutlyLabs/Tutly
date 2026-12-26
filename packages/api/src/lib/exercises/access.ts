import { TRPCError } from "@trpc/server";

import type { TRPCContext } from "../../trpc";
import {
  canManageAssignment,
  requireAssignmentReadAccess,
  requireUser,
} from "../authorization";
import { sittingForExercise } from "../papers/exercises";

/** How much of a hand-in its student sees. */
export type ShownResults = "all" | "visible" | "none";

export interface OpenedExercise {
  user: ReturnType<typeof requireUser>;
  courseId: string | null;
  isStaff: boolean;
  enrollment: { id: string } | null;
  /** Only in a test. */
  endsAt: Date | null;
  /** The test is over and its answers are shown: only for reading. */
  isClosed: boolean;
  results: ShownResults;
}

/**
 * Who may open an exercise, and as what. Every call about an exercise goes
 * through here, so an exercise inside a test only has to be let in once.
 */
export async function openExercise(
  ctx: TRPCContext,
  exerciseId: string,
): Promise<OpenedExercise> {
  const user = requireUser(ctx);
  const inTest = await ctx.db.attachment.findUnique({
    where: { id: exerciseId, partOfId: { not: null } },
    select: { partOfId: true },
  });
  if (inTest?.partOfId)
    return sittingForExercise(ctx, {
      id: exerciseId,
      partOfId: inTest.partOfId,
    });
  const assignment = await requireAssignmentReadAccess(ctx, exerciseId);
  const isStaff = canManageAssignment(user, assignment);
  const courseId = assignment.course?.id ?? assignment.class?.course?.id;
  const enrollment = courseId
    ? await ctx.db.enrolledUsers.findFirst({
        where: { username: user.username, courseId },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      })
    : null;
  return {
    user,
    courseId: courseId ?? null,
    isStaff,
    enrollment,
    endsAt: null,
    isClosed: false,
    results: "all",
  };
}

/** Before anything of the student is stored. */
export function requireTimeLeft({ isClosed }: OpenedExercise) {
  if (isClosed)
    throw new TRPCError({ code: "FORBIDDEN", message: "The time is over." });
}
