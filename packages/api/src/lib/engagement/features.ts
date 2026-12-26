import type { Role } from "@tutly/db/browser";
import type { EngagementFeature } from "@tutly/utils/engagement";
import { ENGAGEMENT_FEATURES } from "@tutly/utils/engagement";

import type { TRPCContext } from "../../trpc";
import { requireUser } from "../authorization";

interface Flag {
  enabled: boolean;
  allowedRoles: Role[];
  courseIds: string[];
  organizationIds: string[];
}

export interface FeatureTarget {
  role: Role;
  organizationId: string | null;
  courseId?: string | null;
}

/** On when the flag is on and lists the course or its organisation. */
export function resolveFeature(
  flag: Flag | null | undefined,
  { role, organizationId, courseId }: FeatureTarget,
): boolean {
  if (!flag?.enabled) return false;
  if (flag.allowedRoles.length > 0 && !flag.allowedRoles.includes(role))
    return false;
  return (
    (!!courseId && flag.courseIds.includes(courseId)) ||
    (!!organizationId && flag.organizationIds.includes(organizationId))
  );
}

async function loadFlags(
  db: TRPCContext["db"],
  keys: readonly EngagementFeature[],
) {
  const flags = await db.featureFlag.findMany({
    where: { key: { in: [...keys] } },
    select: {
      key: true,
      enabled: true,
      allowedRoles: true,
      courseIds: true,
      organizationIds: true,
    },
  });
  return new Map(flags.map((flag) => [flag.key, flag]));
}

export async function isFeatureOn(
  db: TRPCContext["db"],
  feature: EngagementFeature,
  target: FeatureTarget,
): Promise<boolean> {
  const flags = await loadFlags(db, [feature]);
  return resolveFeature(flags.get(feature), target);
}

/** Whether it is on in at least one of a person's courses. */
export async function isFeatureOnInAny(
  db: TRPCContext["db"],
  feature: EngagementFeature,
  { role, organizationId }: Omit<FeatureTarget, "courseId">,
  courseIds: readonly string[],
): Promise<boolean> {
  const flag = (await loadFlags(db, [feature])).get(feature);
  return courseIds.some((courseId) =>
    resolveFeature(flag, { role, organizationId, courseId }),
  );
}

/**
 * What is on in each course the caller owns, runs, mentors in or studies. An
 * admin has all courses of the college.
 */
export async function featuresOfMyCourses(
  ctx: TRPCContext,
  keys: readonly EngagementFeature[] = ENGAGEMENT_FEATURES,
): Promise<{ courseId: string; features: EngagementFeature[] }[]> {
  const { id, username, role, organizationId } = requireUser(ctx);
  const [courses, flags] = await Promise.all([
    ctx.db.course.findMany({
      where: {
        // Nothing is earned in one's own courses.
        isPersonal: false,
        OR: [
          { createdById: id },
          { courseAdmins: { some: { id } } },
          ...(role === "ADMIN" && organizationId
            ? [{ createdBy: { organizationId } }]
            : []),
          {
            enrolledUsers: {
              some: { OR: [{ username }, { mentorUsername: username }] },
            },
          },
        ],
      },
      select: { id: true },
    }),
    loadFlags(ctx.db, keys),
  ]);
  return courses.map(({ id: courseId }) => ({
    courseId,
    features: keys.filter((feature) =>
      resolveFeature(flags.get(feature), { role, organizationId, courseId }),
    ),
  }));
}
