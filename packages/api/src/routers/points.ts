import { z } from "zod";

import type { pointCategory } from "@tutly/db/browser";

import { requireSubmissionReviewAccess } from "../lib/authorization";
import { recordAct } from "../lib/engagement/record-act";
import { withLock } from "../lib/idempotency";
import { announce } from "../lib/notifications/announce";
import { createTRPCRouter, permissionProcedure } from "../trpc";

export const pointsRouter = createTRPCRouter({
  addPoints: permissionProcedure("submission", "evaluate")
    .input(
      z.object({
        submissionId: z.string(),
        marks: z.array(
          z.object({
            category: z.string().transform((val) => val as pointCategory),
            score: z.number().int().min(0).nullable(),
          }),
        ),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const currentUser = ctx.session.user;
      const submission = await requireSubmissionReviewAccess(
        ctx,
        input.submissionId,
      );

      const { submissionId } = input;
      const lock = ["points", submissionId];
      let hasNewMark = false;
      const points = await withLock(ctx.db, lock, async (tx) => {
        const existing = await tx.point.findMany({ where: { submissionId } });
        const points = [];
        for (const { category, score } of input.marks) {
          const current = existing.find((p) => p.category === category);
          if (current?.score === score) {
            points.push(current);
            continue;
          }
          if (score === null) {
            if (!current) continue;
            await tx.point.deleteMany({ where: { submissionId, category } });
          } else {
            hasNewMark = true;
            points.push(
              await tx.point.upsert({
                where: { submissionId_category: { submissionId, category } },
                create: { submissionId, category, score },
                update: { score },
              }),
            );
          }
          await tx.events.create({
            data: {
              eventCategory: "ASSIGNMENT_EVALUATION",
              causedById: currentUser.id,
              eventCategoryDataId: submissionId,
            },
          });
        }
        return points;
      });
      recordAct(ctx.db, { type: "submission.marked", submissionId });
      if (hasNewMark) {
        announce(ctx.db, {
          type: "ASSIGNMENT_REVIEWED",
          objectId: submissionId,
          courseId: submission.enrolledUser.courseId,
          causedById: currentUser.id,
        });
      }
      return points;
    }),
});
