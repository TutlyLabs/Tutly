import { TRPCError } from "@trpc/server";
import { z } from "zod";

import {
  COURSE_SWITCHES,
  ENGAGEMENT_FEATURES,
  FEATURE_NEEDS,
} from "@tutly/utils/engagement";

import { requireCourseManageAccess } from "../lib/authorization";
import { featuresOfMyCourses } from "../lib/engagement/features";
import { recordAct } from "../lib/engagement/record-act";
import { switchFeature } from "../lib/engagement/switches";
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

  /** The switches of one course, for its staff. Only what has been released. */
  ofCourse: permissionProcedure("featureFlag", "update")
    .input(z.object({ courseId: courseIdSchema }))
    .output(
      z.array(
        z.object({
          feature: z.enum(COURSE_SWITCHES),
          isOn: z.boolean(),
          /** On for the whole college, so it cannot be switched here. */
          isForCollege: z.boolean(),
        }),
      ),
    )
    .query(async ({ ctx, input: { courseId } }) => {
      await requireCourseManageAccess(ctx, courseId);
      const { organizationId } = ctx.session.user;
      const flags = await ctx.db.featureFlag.findMany({
        where: { key: { in: [...ENGAGEMENT_FEATURES] }, enabled: true },
        select: { key: true, courseIds: true, organizationIds: true },
      });
      const flagOf = (key: string) => flags.find((flag) => flag.key === key);
      return COURSE_SWITCHES.flatMap((feature) => {
        const flag = flagOf(feature);
        const needs = FEATURE_NEEDS[feature] ?? [];
        if (!flag || !needs.every(flagOf)) return [];
        const isForCollege =
          !!organizationId && flag.organizationIds.includes(organizationId);
        const isOn = isForCollege || flag.courseIds.includes(courseId);
        return [{ feature, isOn, isForCollege }];
      });
    }),

  /**
   * Switches a released feature for one course, or without `courseId` for the
   * caller's organisation. What it cannot do without goes along.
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

      const place = courseId
        ? { courseId }
        : { organizationId: organizationId! };
      const started = await switchFeature(ctx.db, feature, on, place);
      if (started === null) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "This feature has not been released",
        });
      }
      for (const one of started) {
        recordAct(ctx.db, {
          type: "feature.switchedOn",
          feature: one,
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
