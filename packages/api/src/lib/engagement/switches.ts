import type { Db } from "@tutly/db";
import type { EngagementFeature } from "@tutly/utils/engagement";
import { Prisma } from "@tutly/db/client";
import {
  COURSE_SWITCHES,
  ENGAGEMENT_FEATURES,
  FEATURE_NEEDS,
} from "@tutly/utils/engagement";

/** What instructors can switch: released, with all it cannot do without. */
export async function releasedSwitches(db: Db) {
  const flags = await db.featureFlag.findMany({
    where: { key: { in: [...ENGAGEMENT_FEATURES] }, enabled: true },
    select: { key: true, courseIds: true, organizationIds: true },
  });
  const flagOf = (key: string) => flags.find((flag) => flag.key === key);
  return COURSE_SWITCHES.flatMap((feature) => {
    const flag = flagOf(feature);
    const needs = FEATURE_NEEDS[feature] ?? [];
    return flag && needs.every(flagOf) ? [{ feature, flag }] : [];
  });
}

type Place = { courseId: string } | { organizationId: string };

/**
 * Switches a feature and what it cannot do without. Something it needed goes
 * off with it, unless another feature still needs it. Returns what is newly on,
 * or `null` when one of them has not been released.
 */
export function switchFeature(
  db: Db,
  feature: EngagementFeature,
  on: boolean,
  place: Place,
): Promise<EngagementFeature[] | null> {
  const [column, id] =
    "courseId" in place
      ? ([Prisma.sql`"courseIds"`, place.courseId] as const)
      : ([Prisma.sql`"organizationIds"`, place.organizationId] as const);
  return db.$transaction(async (tx) => {
    // Locked in one order, so two people switching at once both count.
    const flags = await tx.$queryRaw<{ key: string; isOn: boolean }[]>`
      select key, ${id} = any(${column}) as "isOn" from "FeatureFlag"
      where key = any(${[...ENGAGEMENT_FEATURES]}) order by key for update`;
    const isOn = (key: EngagementFeature) =>
      flags.some((flag) => flag.key === key && flag.isOn);
    const needs = FEATURE_NEEDS[feature] ?? [];
    const stillNeeded = ENGAGEMENT_FEATURES.filter(
      (other) => other !== feature && isOn(other),
    ).flatMap((other) => FEATURE_NEEDS[other] ?? []);
    const wanted = on
      ? [feature, ...needs]
      : [feature, ...needs.filter((need) => !stillNeeded.includes(need))];
    if (wanted.some((key) => !flags.some((flag) => flag.key === key)))
      return null;
    const changed = wanted.filter((key) => isOn(key) !== on);
    const others = Prisma.sql`array_remove(${column}, ${id})`;
    await tx.$executeRaw`
      update "FeatureFlag" set "updatedAt" = now(), ${column} =
        ${on ? Prisma.sql`array_append(${others}, ${id})` : others}
      where key = any(${changed})`;
    return on ? changed : [];
  });
}
