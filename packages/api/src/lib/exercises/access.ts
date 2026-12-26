import type { TRPCContext } from "../../trpc";
import {
  canManageAssignment,
  requireAssignmentReadAccess,
  requireUser,
} from "../authorization";

/** How much of a hand-in its student sees. */
export type ShownResults = "all" | "visible" | "none";

/**
 * Who may open an exercise, and as what. Every call about an exercise goes
 * through here, so an exercise inside a test only has to be let in once.
 */
export async function openExercise(ctx: TRPCContext, exerciseId: string) {
  const user = requireUser(ctx);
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
    endsAt: null as Date | null,
    results: "all" as ShownResults,
  };
}
export type OpenedExercise = Awaited<ReturnType<typeof openExercise>>;
