import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { recordAct } from "../lib/engagement/record-act";
import { announce } from "../lib/notifications/announce";
import { feedbackChange } from "../lib/submission-writes";
import { requireSubmissionReviewAccess } from "../lib/workspace-access";
import { createTRPCRouter, protectedProcedure } from "../trpc";

export const reviewsRouter = createTRPCRouter({
  /**
   * Lets the student show the feedback on their profile, with the name of who
   * agrees here. It appears only if the student wants it too.
   */
  shareFeedback: protectedProcedure
    .input(z.object({ submissionId: z.string(), share: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const { id, overallFeedback } = await requireSubmissionReviewAccess(
        ctx,
        input.submissionId,
      );
      if (input.share && !overallFeedback?.trim())
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Write feedback first",
        });
      await ctx.db.submission.update({
        where: { id },
        data: { feedbackSharedById: input.share ? ctx.session.user.id : null },
        select: { id: true },
      });
      return { isShared: input.share };
    }),

  updateReview: protectedProcedure
    .input(
      z.object({
        submissionId: z.string(),
        status: z
          .enum([
            "NEEDS_REVIEW",
            "REVIEWED",
            "CHANGES_REQUESTED",
            "AUTO_SCORED",
          ])
          .optional(),
        feedback: z.string().optional(),
        manualScore: z.number().int().min(0).optional(),
        maxScore: z.number().int().min(0).optional(),
        applyManualOverride: z.boolean().default(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const submission = await requireSubmissionReviewAccess(
        ctx,
        input.submissionId,
      );
      const reviewedAt =
        input.status === "REVIEWED" || input.status === "CHANGES_REQUESTED"
          ? new Date()
          : undefined;

      const review = await ctx.db.submissionReview.upsert({
        where: { submissionId: submission.id },
        create: {
          submissionId: submission.id,
          assignmentId: submission.attachmentId,
          reviewerId: ctx.session.user.id,
          status: input.status ?? "REVIEWED",
          feedback: input.feedback,
          manualScore: input.manualScore,
          maxScore: input.maxScore,
          reviewedAt,
        },
        update: {
          reviewerId: ctx.session.user.id,
          status: input.status,
          feedback: input.feedback,
          manualScore: input.manualScore,
          maxScore: input.maxScore,
          reviewedAt,
        },
      });

      if (input.feedback !== undefined) {
        await ctx.db.submission.update({
          where: { id: submission.id },
          data: feedbackChange(submission, input.feedback),
        });
      }

      if (input.manualScore !== undefined && input.applyManualOverride) {
        await ctx.db.point.upsert({
          where: {
            submissionId_category: {
              submissionId: submission.id,
              category: "TESTS",
            },
          },
          create: {
            submissionId: submission.id,
            category: "TESTS",
            score: input.manualScore,
            maxScore: input.maxScore ?? review.maxScore,
            source: "manual_override",
            feedback: input.feedback,
            metadata: {
              reviewerId: ctx.session.user.id,
              reviewId: review.id,
            } as never,
          },
          update: {
            score: input.manualScore,
            maxScore: input.maxScore ?? review.maxScore,
            source: "manual_override",
            feedback: input.feedback,
            metadata: {
              reviewerId: ctx.session.user.id,
              reviewId: review.id,
            } as never,
          },
        });
        announce(ctx.db, {
          type: "ASSIGNMENT_REVIEWED",
          objectId: submission.id,
          courseId: submission.enrolledUser.courseId,
          causedById: ctx.session.user.id,
        });
      }

      recordAct(ctx.db, {
        type: "submission.marked",
        submissionId: submission.id,
      });
      return review;
    }),
});
