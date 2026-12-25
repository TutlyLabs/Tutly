import type { Db } from "@tutly/db";

import type { ClassRecord } from "../../schemas/classroom";

export const rowOf = (userId: string, videoId: string) => ({
  userId_videoId: { userId, videoId },
});

/**
 * A progress row means that the student opened the class: `createdAt` is the
 * first visit, `updatedAt` the latest. Most videos are embeds that tell no more.
 */
export async function markOpened(db: Db, userId: string, videoId: string) {
  const { createdAt } = await db.videoProgress.upsert({
    where: rowOf(userId, videoId),
    create: { userId, videoId, positionSec: 0 },
    update: { updatedAt: new Date() },
    select: { createdAt: true },
  });
  return createdAt;
}

/** The student's own word, so nothing may be awarded for it. */
export async function markDone(
  db: Db,
  userId: string,
  videoId: string,
  done: boolean,
) {
  const completedAt = done ? new Date() : null;
  const row = await db.videoProgress.upsert({
    where: rowOf(userId, videoId),
    create: { userId, videoId, positionSec: 0, completedAt },
    update: { completedAt },
    select: { completedAt: true },
  });
  return row.completedAt;
}

/** The strongest sign first; "missed" needs attendance that was taken. */
export function recordOf(mine: {
  openedAt: Date | null;
  doneAt: Date | null;
  attended: boolean | null;
  isMarked: boolean;
}): ClassRecord {
  if (mine.doneAt) return "DONE";
  if (mine.attended) return "ATTENDED";
  if (mine.openedAt) return "OPENED";
  return mine.isMarked ? "MISSED" : "NONE";
}
