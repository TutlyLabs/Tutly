import type { Db } from "@tutly/db";
import { createLogger } from "@tutly/logger";

import type { Earned } from "./awards";
import { recordedItems } from "./look-back";
import { coursesWith } from "./reach";

const logger = createLogger("api:engagement");

/** Rests twice as long as it works, so requests always come first. */
const REST_FACTOR = 2;
const MIN_REST_MS = 50;
const ATTEMPTS = 3;

/** Everything up to here is done. */
export interface BackfillCursor {
  courseId: string;
  position: string | null;
}

export interface BackfillOptions {
  scope: { courseId: string | null; organizationId: string | null };
  after: BackfillCursor | null;
  /** Stops after this long and says where to go on. */
  budgetMs: number;
  onEarned?: (earned: Earned[], now: Date) => Promise<void>;
  rest?: (ms: number) => Promise<void>;
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Gives students what they earned before points were switched on, one item at a
 * time with pauses. Returns where to go on, or `null` when all is done. The
 * ledger counts nothing twice, so starting again from the beginning is safe.
 */
export async function runBackfill(
  db: Db,
  { scope, after, budgetMs, onEarned, rest = sleep }: BackfillOptions,
): Promise<BackfillCursor | null> {
  const startedAt = performance.now();
  const courses = (await coursesWith(db, "engagement.points", scope)).filter(
    ({ id }) => after === null || id >= after.courseId,
  );
  for (const { id: courseId } of courses) {
    let position = after?.courseId === courseId ? after.position : null;
    let items = await recordedItems(db, courseId, position);
    while (items.length > 0) {
      for (const item of items) {
        const before = performance.now();
        await count(item.position, () => item.settle(new Date()));
        position = item.position;
        const done = performance.now();
        if (done - startedAt >= budgetMs) return { courseId, position };
        await rest(Math.max(MIN_REST_MS, (done - before) * REST_FACTOR));
      }
      items = await recordedItems(db, courseId, position);
    }
  }
  return null;

  async function count(item: string, settle: () => Promise<Earned[]>) {
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      try {
        const earned = await settle();
        if (earned.length > 0) await onEarned?.(earned, new Date());
        return;
      } catch (err) {
        // One broken record must not stop everyone behind it.
        logger.error({ err, item, attempt }, "could not count an item");
        await rest(MIN_REST_MS * 10);
      }
    }
  }
}
