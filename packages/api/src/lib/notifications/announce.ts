import type { Db } from "@tutly/db";
import { createLogger } from "@tutly/logger";

import type { GroupedEvent } from "./settings";
import { announceGroup } from "../../jobs/announce-group";
import { enqueueAndForget } from "../../jobs/enqueue";
import { idempotentId } from "../idempotency";
import { SETTLE_MS } from "./group";
import { CATEGORY_OF, getAudience } from "./settings";

const logger = createLogger("api:notifications");

const BACKDATED_MS = 24 * 60 * 60 * 1_000;

export interface AnnouncedEvent {
  type: GroupedEvent;
  /** The class, assignment or submission. */
  objectId: string;
  courseId: string | null;
  causedById: string;
  /** The date shown for the item. Old material that is added now stays quiet. */
  datedAt?: Date;
  /**
   * An item is announced once, ever. With this it is looked at again, because it
   * may now concern other people; whoever was told before must be left out.
   */
  again?: boolean;
}

async function record(db: Db, event: AnnouncedEvent): Promise<void> {
  const { type, objectId, courseId, causedById, datedAt, again } = event;
  if (!courseId) return;
  if (datedAt && Date.now() - datedAt.getTime() > BACKDATED_MS) return;
  if (!(await getAudience(db, type))) return;

  const id = idempotentId(objectId, "announce", type);
  const waiting = { announceToCourseId: courseId, causedById };
  const { count } = await db.events.createMany({
    data: [
      {
        ...waiting,
        id,
        eventCategory: CATEGORY_OF[type],
        eventCategoryDataId: objectId,
      },
    ],
    skipDuplicates: true,
  });
  if (count === 0) {
    if (!again) return;
    await db.events.update({
      where: { id },
      data: { ...waiting, createdAt: new Date() },
    });
  }
  await enqueueAndForget(
    announceGroup,
    { eventType: type, courseId },
    {
      delayMs: SETTLE_MS,
      key: JSON.stringify([courseId, type, Math.floor(Date.now() / SETTLE_MS)]),
    },
  );
}

/**
 * Tells the people concerned, a little later and grouped with similar events.
 * Returns at once and never throws, so it cannot slow down or fail the action.
 */
export function announce(db: Db, event: AnnouncedEvent): void {
  void record(db, event).catch((err: unknown) =>
    logger.error({ err, type: event.type }, "could not record notification"),
  );
}

/** After every upload or correction: tells whoever turns out to have been away. */
export const announceMissedClass = (
  db: Db,
  cls: { classId: string; courseId: string | null; causedById: string },
): void =>
  announce(db, {
    type: "ATTENDANCE_MISSED",
    objectId: cls.classId,
    courseId: cls.courseId,
    causedById: cls.causedById,
    again: true,
  });
