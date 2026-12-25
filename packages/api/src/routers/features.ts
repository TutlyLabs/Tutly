import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { ENGAGEMENT_FEATURES } from "@tutly/utils/engagement";

import {
  requireCourseManageAccess,
  requireCourseReadAccess,
} from "../lib/authorization";
import {
  featuresForCourse,
  featuresOfMyCourses,
} from "../lib/engagement/features";
import { recordAct } from "../lib/engagement/record-act";
import { courseIdSchema } from "../schemas/common";
import { okSchema } from "../schemas/engagement";
import {
  createTRPCRouter,
  permissionProcedure,
  superAdminProcedure,
} from "../trpc";

const featureSchema = z.enum(ENGAGEMENT_FEATURES);

export const featuresRouter = createTRPCRouter({
  /** What is on in each course the caller belongs to. */
  mine: permissionProcedure("featureFlag", "read")
    .output(
      z.array(
        z.object({ courseId: z.string(), features: z.array(featureSchema) }),
      ),
    )
    .query(({ ctx }) => featuresOfMyCourses(ctx)),

  forCourse: permissionProcedure("featureFlag", "read")
    .input(z.object({ courseId: courseIdSchema }))
    .output(z.array(featureSchema))
    .query(async ({ ctx, input }) => {
      await requireCourseReadAccess(ctx, input.courseId);
      return featuresForCourse(ctx, input.courseId);
    }),

  /**
   * Switches a released feature for one course, or without `courseId` for the
   * caller's organisation. "default" removes the choice again.
   */
  set: permissionProcedure("engagement", "configure")
    .input(
      z.object({
        feature: featureSchema,
        courseId: courseIdSchema.optional(),
        state: z.enum(["on", "off", "default"]),
      }),
    )
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      const { role, organizationId } = ctx.session.user;
      if (input.courseId) await requireCourseManageAccess(ctx, input.courseId);
      else if (role === "INSTRUCTOR" || !organizationId)
        throw new TRPCError({ code: "FORBIDDEN" });

      const flag = await ctx.db.featureFlag.findUnique({
        where: { key: input.feature },
        select: { id: true },
      });
      if (!flag) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "This feature has not been released",
        });
      }

      const flagId = flag.id;
      const { courseId } = input;
      const enabled = input.state === "on";
      if (input.state === "default") {
        await ctx.db.featureFlagScope.deleteMany({
          where: courseId ? { flagId, courseId } : { flagId, organizationId },
        });
      } else if (courseId) {
        await ctx.db.featureFlagScope.upsert({
          where: { flagId_courseId: { flagId, courseId } },
          create: { flagId, courseId, enabled },
          update: { enabled },
        });
      } else if (organizationId) {
        await ctx.db.featureFlagScope.upsert({
          where: { flagId_organizationId: { flagId, organizationId } },
          create: { flagId, organizationId, enabled },
          update: { enabled },
        });
      }
      // Clearing an "off" can switch a feature on as well.
      if (input.state !== "off") {
        recordAct(ctx.db, {
          type: "feature.switchedOn",
          feature: input.feature,
          courseId: courseId ?? null,
          organizationId: courseId ? null : organizationId,
        });
      }
      return { ok: true as const };
    }),

  /**
   * Makes a feature available to switch on, or stops it everywhere at once.
   * Releasing alone switches nothing on.
   */
  release: superAdminProcedure
    .input(z.object({ feature: featureSchema, enabled: z.boolean() }))
    .output(okSchema)
    .mutation(async ({ ctx, input: { feature: key, enabled } }) => {
      await ctx.db.featureFlag.upsert({
        where: { key },
        create: { key, enabled },
        update: { enabled },
      });
      if (enabled) {
        recordAct(ctx.db, {
          type: "feature.switchedOn",
          feature: key,
          courseId: null,
          organizationId: null,
        });
      }
      return { ok: true as const };
    }),
});
