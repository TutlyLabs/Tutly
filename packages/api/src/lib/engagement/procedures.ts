import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { ActionsOf, Resource } from "@tutly/auth/permissions";
import type { EngagementFeature } from "@tutly/utils/engagement";

import type { TRPCContext } from "../../trpc";
import { classIdSchema, courseIdSchema } from "../../schemas/common";
import { permissionProcedure } from "../../trpc";
import {
  requireClassReadAccess,
  requireCourseManageAccess,
  requireCourseReadAccess,
  requireUser,
} from "../authorization";
import { featuresOfMyCourses, isFeatureOn } from "./features";

/** "manage" is for the course's own staff, "read" for everyone in it. */
type Access = "read" | "manage";

const featureOff = () =>
  new TRPCError({
    code: "FORBIDDEN",
    message: "This feature is not switched on",
  });

export async function requireCourseFeature(
  ctx: TRPCContext,
  courseId: string,
  /** With several, one of them is enough. */
  feature: EngagementFeature | readonly EngagementFeature[],
  access: Access = "read",
) {
  const { role, organizationId } = requireUser(ctx);
  if (access === "manage") await requireCourseManageAccess(ctx, courseId);
  else await requireCourseReadAccess(ctx, courseId);
  const target = { role, organizationId, courseId };
  const features = typeof feature === "string" ? [feature] : feature;
  const areOn = await Promise.all(
    features.map((one) => isFeatureOn(ctx.db, one, target)),
  );
  if (!areOn.some(Boolean)) throw featureOff();
}

/** Takes a `courseId`; checks the role, the course and the feature. */
export function courseProcedure<R extends Resource>(
  resource: R,
  action: ActionsOf<R>,
  feature: EngagementFeature,
  access?: Access,
) {
  return permissionProcedure(resource, action)
    .input(z.object({ courseId: courseIdSchema }))
    .use(async ({ ctx, input, next }) => {
      await requireCourseFeature(ctx, input.courseId, feature, access);
      return next();
    });
}

/** Takes a `classId`, checks the same for its course, and adds `ctx.courseId`. */
export function classProcedure<R extends Resource>(
  resource: R,
  action: ActionsOf<R>,
  feature: EngagementFeature | readonly EngagementFeature[],
  access?: Access,
) {
  return permissionProcedure(resource, action)
    .input(z.object({ classId: classIdSchema }))
    .use(async ({ ctx, input, next }) => {
      const { courseId } = await requireClassReadAccess(ctx, input.classId);
      if (!courseId) throw new TRPCError({ code: "NOT_FOUND" });
      await requireCourseFeature(ctx, courseId, feature, access);
      return next({ ctx: { courseId } });
    });
}

/**
 * For calls about the caller or about a record in one of their courses. Adds
 * `ctx.courseIds`, the caller's courses with the feature on. A handler that
 * loads a record by id must check that its course is in that list.
 */
export function memberProcedure<R extends Resource>(
  resource: R,
  action: ActionsOf<R>,
  feature: EngagementFeature,
) {
  return permissionProcedure(resource, action).use(async ({ ctx, next }) => {
    const courses = await featuresOfMyCourses(ctx, [feature]);
    const courseIds = courses
      .filter((course) => course.features.length > 0)
      .map((course) => course.courseId);
    if (courseIds.length === 0) throw featureOff();
    return next({ ctx: { courseIds } });
  });
}
