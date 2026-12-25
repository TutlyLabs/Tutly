import type { Role } from "@tutly/db/browser";
import type { EngagementFeature } from "@tutly/utils/engagement";
import { ENGAGEMENT_FEATURES } from "@tutly/utils/engagement";

import type { TRPCContext } from "../../trpc";
import { requireUser } from "../authorization";

interface FlagWithScopes {
  enabled: boolean;
  allowedRoles: Role[];
  scopes: {
    organizationId: string | null;
    courseId: string | null;
    enabled: boolean;
  }[];
}

export interface FeatureTarget {
  role: Role;
  organizationId: string | null;
  courseId?: string | null;
}

/**
 * On when the flag itself is on and the organisation or the course switched it
 * on. An organisation or course that switched it off always wins.
 */
export function resolveFeature(
  flag: FlagWithScopes | null | undefined,
  target: FeatureTarget,
): boolean {
  if (!flag?.enabled) return false;
  if (flag.allowedRoles.length > 0 && !flag.allowedRoles.includes(target.role))
    return false;
  const scopes = flag.scopes.filter(
    (scope) =>
      (scope.courseId !== null && scope.courseId === target.courseId) ||
      (scope.organizationId !== null &&
        scope.organizationId === target.organizationId),
  );
  return scopes.length > 0 && scopes.every((scope) => scope.enabled);
}

async function loadFlags(
  db: TRPCContext["db"],
  organizationId: string | null,
  courseIds: string[],
  keys: readonly EngagementFeature[] = ENGAGEMENT_FEATURES,
) {
  const flags = await db.featureFlag.findMany({
    where: { key: { in: [...keys] } },
    select: {
      key: true,
      enabled: true,
      allowedRoles: true,
      scopes: {
        where: {
          OR: [
            { courseId: { in: courseIds } },
            ...(organizationId ? [{ organizationId }] : []),
          ],
        },
        select: { organizationId: true, courseId: true, enabled: true },
      },
    },
  });
  return new Map(flags.map((flag) => [flag.key, flag]));
}

/** For code without a request, such as jobs and the act handler. */
export async function isFeatureOn(
  db: TRPCContext["db"],
  feature: EngagementFeature,
  target: FeatureTarget,
): Promise<boolean> {
  const flags = await loadFlags(
    db,
    target.organizationId,
    target.courseId ? [target.courseId] : [],
    [feature],
  );
  return resolveFeature(flags.get(feature), target);
}

export async function featuresForCourse(
  ctx: TRPCContext,
  courseId: string,
): Promise<EngagementFeature[]> {
  const { role, organizationId } = requireUser(ctx);
  const flags = await loadFlags(ctx.db, organizationId, [courseId]);
  return ENGAGEMENT_FEATURES.filter((feature) =>
    resolveFeature(flags.get(feature), { role, organizationId, courseId }),
  );
}

async function myCourseIds(ctx: TRPCContext): Promise<string[]> {
  const user = requireUser(ctx);
  const courses = await ctx.db.course.findMany({
    where: {
      OR: [
        { createdById: user.id },
        { courseAdmins: { some: { id: user.id } } },
        {
          enrolledUsers: {
            some: {
              OR: [
                { username: user.username },
                { mentorUsername: user.username },
              ],
            },
          },
        },
      ],
    },
    select: { id: true },
  });
  return courses.map((course) => course.id);
}

export async function featuresOfMyCourses(
  ctx: TRPCContext,
  keys: readonly EngagementFeature[] = ENGAGEMENT_FEATURES,
): Promise<{ courseId: string; features: EngagementFeature[] }[]> {
  const { role, organizationId } = requireUser(ctx);
  const courseIds = await myCourseIds(ctx);
  if (courseIds.length === 0) return [];
  const flags = await loadFlags(ctx.db, organizationId, courseIds, keys);
  return courseIds.map((courseId) => ({
    courseId,
    features: keys.filter((feature) =>
      resolveFeature(flags.get(feature), { role, organizationId, courseId }),
    ),
  }));
}
