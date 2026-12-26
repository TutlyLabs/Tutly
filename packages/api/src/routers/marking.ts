import { z } from "zod";

import {
  requireAssignmentReadAccess,
  requireSubmissionReviewAccess,
} from "../lib/authorization";
import { recordAct } from "../lib/engagement/record-act";
import {
  markingList,
  markingOverview,
  markingQueue,
  saveMark,
} from "../lib/marking";
import { announce } from "../lib/notifications/announce";
import { assignmentIdSchema } from "../schemas/common";
import {
  markingListInputSchema,
  markingListSchema,
  markingOverviewSchema,
  markingQueueSchema,
  saveMarkSchema,
} from "../schemas/marking";
import { createTRPCRouter, permissionProcedure } from "../trpc";

const marker = permissionProcedure("submission", "evaluate");

/** Mentors mark their own students, instructors everyone in their courses. */
export const markingRouter = createTRPCRouter({
  overview: marker
    .output(markingOverviewSchema)
    .query(({ ctx }) => markingOverview(ctx.db, ctx.session.user)),

  list: marker
    .input(markingListInputSchema)
    .output(markingListSchema)
    .query(({ ctx, input }) => markingList(ctx.db, ctx.session.user, input)),

  queue: marker
    .input(z.object({ assignmentId: assignmentIdSchema }))
    .output(markingQueueSchema)
    .query(async ({ ctx, input }) => {
      await requireAssignmentReadAccess(ctx, input.assignmentId);
      return markingQueue(ctx.db, ctx.session.user, input.assignmentId);
    }),

  save: marker.input(saveMarkSchema).mutation(async ({ ctx, input }) => {
    const { submissionId } = input;
    const submission = await requireSubmissionReviewAccess(ctx, submissionId);
    const { user } = ctx.session;
    const { isNew } = await saveMark(ctx.db, user, submission, input);
    recordAct(ctx.db, { type: "submission.marked", submissionId });
    if (isNew) {
      announce(ctx.db, {
        type: "ASSIGNMENT_REVIEWED",
        objectId: submissionId,
        courseId: submission.enrolledUser.courseId,
        causedById: user.id,
      });
    }
    return { submissionId, score: input.score };
  }),
});
