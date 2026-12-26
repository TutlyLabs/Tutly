import type { Db } from "@tutly/db";
import { createLogger } from "@tutly/logger";

import { deleteOldDrafts } from "../drafts";
import { forgetDeleted } from "../planner/tables";
import { afterEarning } from "./after-earning";
import { closeWeeks, joinEveryone } from "./league";
import { settleRecent } from "./look-back";
import { coursesWith } from "./reach";

const logger = createLogger("api:engagement");

/** A server that restarts at the wrong moment misses a night. */
const LOOK_BACK_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * Nightly upkeep: closes finished weeks, repairs what a lost act left behind,
 * and prepares the new week. Nothing on a screen waits for it, and running it
 * twice or a day late is harmless.
 */
export async function runDaily(db: Db, now = new Date()): Promise<void> {
  const failures: unknown[] = [];
  // One college with a problem must not hold up the others.
  const attempt = async (what: string, work: () => Promise<unknown>) => {
    try {
      await work();
    } catch (err) {
      logger.error({ err, what }, "engagement upkeep failed");
      failures.push(err);
    }
  };

  await attempt("deleting old drafts", () => deleteOldDrafts(db, now));
  await attempt("forgetting deleted plans", () => forgetDeleted(db, now));
  await attempt("closing weeks", () => closeWeeks(db, now));
  await attempt("looking back", async () => {
    const since = new Date(now.getTime() - LOOK_BACK_MS);
    await afterEarning(db, await settleRecent(db, now, since), now);
  });
  const inLeagues = await coursesWith(db, "engagement.league");
  const colleges = new Set(
    inLeagues.flatMap((course) => course.organizationId ?? []),
  );
  for (const organizationId of colleges)
    await attempt("joining leagues", () =>
      joinEveryone(db, organizationId, now),
    );

  if (failures.length > 0) throw new Error("engagement upkeep is incomplete");
}
