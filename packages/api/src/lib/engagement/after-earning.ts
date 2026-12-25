import type { Db } from "@tutly/db";

import type { Earned } from "./awards";
import { joinLeague } from "./league";

/**
 * Runs after points have changed, once per act. This is the place for anything
 * that follows from points, such as badges. It may run again for the same act,
 * so read what is stored rather than counting calls.
 */
export async function afterEarning(
  db: Db,
  earned: readonly Earned[],
  now: Date,
): Promise<void> {
  const byOrganization = new Map<string, Set<string>>();
  for (const { organizationId, userIds } of earned) {
    if (!organizationId) continue;
    const users = byOrganization.get(organizationId) ?? new Set();
    userIds.forEach((userId) => users.add(userId));
    byOrganization.set(organizationId, users);
  }
  for (const [organizationId, userIds] of byOrganization)
    await joinLeague(db, organizationId, now, [...userIds]);
}
