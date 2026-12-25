import type { Db } from "@tutly/db";

import { settleRecent } from "./look-back";

/** A server that restarts at the wrong moment misses a night. */
const LOOK_BACK_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * Nightly upkeep: repairs what a lost act left behind. Nothing on a screen waits
 * for it, and running it twice or a day late is harmless.
 */
export async function runDaily(db: Db, now = new Date()): Promise<void> {
  await settleRecent(db, now, new Date(now.getTime() - LOOK_BACK_MS));
}
