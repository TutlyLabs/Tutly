import type { Db } from "@tutly/db";

import type { ClassRecord } from "../../schemas/classroom";

export const rowOf = (userId: string, videoId: string) => ({
  userId_videoId: { userId, videoId },
});

/**
 * A progress row means that the student opened the class: `createdAt` is the
 * first visit, `updatedAt` the latest. Most videos are embeds that tell no more.
 * Once a player has sent a position, `updatedAt` is its latest report, so that
 * the browser can tell whether one of its own never arrived.
 */
export async function markOpened(
  db: Db,
  userId: string,
  videoId: string,
  now = new Date(),
) {
  const [row] = await db.$queryRaw<{ createdAt: Date }[]>`
    insert into "VideoProgress" as p
      (id, "userId", "videoId", "positionSec", "createdAt", "updatedAt")
    values
      (gen_random_uuid()::text, ${userId}, ${videoId}, 0, ${now}, ${now})
    on conflict ("userId", "videoId") do update set "updatedAt" =
      case when p."positionSec" > 0 then p."updatedAt" else ${now} end
    returning "createdAt"`;
  return row!.createdAt;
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
