import type { Db } from "@tutly/db";
import type { Role } from "@tutly/db/browser";
import type { BadgeId } from "@tutly/utils/engagement";

import { earnedIn } from "../engagement/badges";
import { isFeatureOnInAny } from "../engagement/features";

/** Kind words for the student, but nothing to hand to a stranger. */
const KEPT_PRIVATE: readonly BadgeId[] = ["late", "back"];

/** The latest first, without dates. A visit never looks for new ones. */
export async function getBadges(
  db: Db,
  person: {
    role: Role;
    organizationId: string | null;
    profile: { badges: unknown } | null;
    enrolledUsers: { course: { id: string } | null }[];
  },
) {
  const earned = earnedIn(person.profile?.badges).filter(
    ({ id }) => !KEPT_PRIVATE.includes(id),
  );
  if (earned.length === 0) return [];
  const courseIds = person.enrolledUsers.flatMap(
    ({ course }) => course?.id ?? [],
  );
  return (await isFeatureOnInAny(db, "engagement.badges", person, courseIds))
    ? earned.map(({ id, count }) => ({ id, count }))
    : [];
}
