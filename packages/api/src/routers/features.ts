import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { ENGAGEMENT_FEATURES } from "@tutly/utils/engagement";

import { requireCourseManageAccess } from "../lib/authorization";
import { featuresOfMyCourses } from "../lib/engagement/features";
import { recordAct } from "../lib/engagement/record-act";
import { courseIdSchema } from "../schemas/common";
import {
  createTRPCRouter,
  permissionProcedure,
  superAdminProcedure,
} from "../trpc";

const featureSchema = z.enum(ENGAGEMENT_FEATURES);

export const featuresRouter = createTRPCRouter({
  mine: permissionProcedure("featureFlag", "read").query(({ ctx }) =>
    featuresOfMyCourses(ctx),
  ),

  /**
   * Switches a released feature for one course, or without `courseId` for the
   * caller's organisation.
   */
  set: permissionProcedure("featureFlag", "update")
    .input(
      z.object({
        feature: featureSchema,
        courseId: courseIdSchema.optional(),
        on: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input: { feature, courseId, on } }) => {
      const { role, organizationId } = ctx.session.user;
      if (courseId) await requireCourseManageAccess(ctx, courseId);
      else if (role === "INSTRUCTOR" || !organizationId)
        throw new TRPCError({ code: "FORBIDDEN" });

      // One statement each, so two people switching at once both count.
      const id = courseId ?? organizationId;
      const updated = courseId
        ? await ctx.db.$executeRaw`
            update "FeatureFlag" set "updatedAt" = now(), "courseIds" =
              case when ${on} then array_append(array_remove("courseIds", ${id}), ${id})
                else array_remove("courseIds", ${id}) end
            where key = ${feature}`
        : await ctx.db.$executeRaw`
            update "FeatureFlag" set "updatedAt" = now(), "organizationIds" =
              case when ${on} then array_append(array_remove("organizationIds", ${id}), ${id})
                else array_remove("organizationIds", ${id}) end
            where key = ${feature}`;
      if (updated === 0) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "This feature has not been released",
        });
      }
      if (on) {
        recordAct(ctx.db, {
          type: "feature.switchedOn",
          feature,
          courseId: courseId ?? null,
          organizationId: courseId ? null : organizationId,
        });
      }
      return { on };
    }),

  /**
   * Makes a feature available to switch on, or stops it everywhere at once.
   * Releasing alone switches nothing on.
   */
  release: superAdminProcedure
    .input(z.object({ feature: featureSchema, enabled: z.boolean() }))
    .mutation(async ({ ctx, input: { feature, enabled } }) => {
      await ctx.db.featureFlag.upsert({
        where: { key: feature },
        create: { key: feature, enabled },
        update: { enabled },
      });
      if (enabled) {
        recordAct(ctx.db, {
          type: "feature.switchedOn",
          feature,
          courseId: null,
          organizationId: null,
        });
      }
      return { enabled };
    }),
});
