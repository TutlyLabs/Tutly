import type { EngagementFeature } from "@tutly/utils/engagement";
import { Prisma } from "@tutly/db/client";

import type { Tx } from "./ledger";

/** The courses in which one college's students have a feature. */
export interface Reach {
  everywhere: boolean;
  courseIds: string[];
}

/** `resolveFeature` for students, answered for all courses at once. */
export async function reachOf<F extends EngagementFeature>(
  db: Pick<Tx, "featureFlag">,
  organizationId: string | null,
  features: readonly F[],
): Promise<Record<F, Reach>> {
  const flags = await db.featureFlag.findMany({
    where: { key: { in: [...features] }, enabled: true },
    select: {
      key: true,
      allowedRoles: true,
      courseIds: true,
      organizationIds: true,
    },
  });
  const reach = (feature: F): Reach => {
    const flag = flags.find((candidate) => candidate.key === feature);
    const roles = flag?.allowedRoles ?? [];
    if (!flag || (roles.length > 0 && !roles.includes("STUDENT")))
      return { everywhere: false, courseIds: [] };
    return {
      everywhere:
        organizationId !== null &&
        flag.organizationIds.includes(organizationId),
      courseIds: flag.courseIds,
    };
  };
  return Object.fromEntries(
    features.map((feature) => [feature, reach(feature)]),
  ) as Record<F, Reach>;
}

export const isInReach = (reach: Reach, courseId: string | null): boolean =>
  reach.everywhere || (courseId !== null && reach.courseIds.includes(courseId));

export const isNowhere = (reach: Reach) =>
  !reach.everywhere && reach.courseIds.length === 0;

/** Writing and time in class count for both, so either one keeps them. */
export async function studyReachOf(
  db: Pick<Tx, "featureFlag">,
  organizationId: string | null,
): Promise<Reach> {
  const reach = await reachOf(db, organizationId, [
    "engagement.points",
    "engagement.streak",
  ]);
  const both = Object.values(reach);
  return {
    everywhere: both.some((one) => one.everywhere),
    courseIds: both.flatMap((one) => one.courseIds),
  };
}

/** `isInReach` for a column holding a course id. */
export const inReachSql = (column: Prisma.Sql, reach: Reach): Prisma.Sql =>
  reach.everywhere
    ? Prisma.sql`true`
    : Prisma.sql`${column} = any(${reach.courseIds}::text[])`;

/**
 * Courses where a feature may be on, for work that goes through all of them.
 * What counts for a student is still decided by the reach of their college.
 */
export async function coursesWith(
  db: Pick<Tx, "featureFlag" | "course">,
  feature: EngagementFeature,
  scope: { courseId: string | null; organizationId: string | null } = {
    courseId: null,
    organizationId: null,
  },
): Promise<{ id: string; organizationId: string | null }[]> {
  const flag = await db.featureFlag.findUnique({
    where: { key: feature },
    select: { enabled: true, courseIds: true, organizationIds: true },
  });
  if (!flag?.enabled) return [];
  const courses = await db.course.findMany({
    where: {
      OR: [
        { id: { in: flag.courseIds } },
        { createdBy: { organizationId: { in: flag.organizationIds } } },
      ],
      ...(scope.courseId ? { id: scope.courseId } : {}),
      ...(scope.organizationId
        ? { createdBy: { organizationId: scope.organizationId } }
        : {}),
    },
    orderBy: { id: "asc" },
    select: { id: true, createdBy: { select: { organizationId: true } } },
  });
  return courses.map(({ id, createdBy }) => ({
    id,
    organizationId: createdBy.organizationId,
  }));
}
