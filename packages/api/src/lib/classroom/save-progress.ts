import type { Db } from "@tutly/db";

import type { Range } from "./ranges";
import type { VideoFields } from "./video";
import { addRanges, lengthOfRanges, parseRanges } from "./ranges";
import { rowOf } from "./record";
import { reportsPosition } from "./video";

/** Seen this much of it, a video is done. Few people watch the goodbye. */
export const DONE_SHARE = 0.9;
/** Double speed is the fastest a report may claim. */
const MAX_SPEED = 2;
/** Players report every minute, so one report never covers more than this. */
const MAX_REPORT_SEC = 180;
const ATTEMPTS = 4;

export interface WatchReport {
  positionSec: number;
  durationSec?: number;
  /** Real playing time since the previous report. */
  playedSec?: number;
  /** The parts of the video that were played. */
  seen?: Range[];
}

/**
 * Stores a player's report. Two devices can report at once, so the row is only
 * written if it is still the one that was read. Returns the playing time that
 * the server's own clock allows for.
 */
export async function saveProgress(
  db: Db,
  userId: string,
  video: VideoFields & { id: string; duration: number | null },
  report: WatchReport,
  now = new Date(),
): Promise<{ playedSec: number; doneAt: Date | null }> {
  const isMeasured = reportsPosition(video);
  for (let attempt = 1; ; attempt += 1) {
    const row = await db.videoProgress.findUnique({
      where: rowOf(userId, video.id),
    });
    const sinceSec = Math.min(
      row ? Math.max(0, now.getTime() - row.updatedAt.getTime()) / 1000 : 0,
      MAX_REPORT_SEC,
    );
    const ranges = isMeasured
      ? addRanges(
          parseRanges(row?.watchedRanges),
          report.seen ?? [],
          sinceSec * MAX_SPEED,
        )
      : [];
    const durationSec = report.durationSec ?? row?.durationSec ?? null;
    const length = video.duration ?? durationSec ?? 0;
    const isDone = length > 0 && lengthOfRanges(ranges) >= length * DONE_SHARE;
    const completedAt = row?.completedAt ?? (isDone ? now : null);
    const data = {
      positionSec: report.positionSec,
      durationSec,
      watchedRanges: ranges.length > 0 ? ranges : undefined,
      completedAt,
      updatedAt: now,
    };
    const { count } = row
      ? await db.videoProgress.updateMany({
          where: { id: row.id, updatedAt: row.updatedAt },
          data,
        })
      : await db.videoProgress.createMany({
          data: { ...data, userId, videoId: video.id },
          skipDuplicates: true,
        });
    if (count > 0) {
      const playedSec = isMeasured
        ? Math.floor(Math.min(report.playedSec ?? 0, sinceSec))
        : 0;
      return { playedSec, doneAt: completedAt };
    }
    // Another device wrote first; its report counts as well.
    if (attempt === ATTEMPTS) return { playedSec: 0, doneAt: completedAt };
  }
}

/**
 * YouTube's length is only known to its player. One opened by the course's own
 * staff can be believed; a student's could make a video seem short.
 */
export function learnLength(
  db: Db,
  staffId: string,
  videoId: string,
  duration: number,
) {
  return db.video.updateMany({
    where: {
      id: videoId,
      videoType: "YOUTUBE",
      duration: null,
      class: {
        some: {
          course: {
            OR: [
              { createdById: staffId },
              { courseAdmins: { some: { id: staffId } } },
            ],
          },
        },
      },
    },
    data: { duration },
  });
}

/**
 * A new link in the same class: what was watched and the chapters belong to the
 * old video.
 * Plain SQL, because an ordinary update would count as a visit.
 */
export async function forgetPositions(
  db: Pick<Db, "$executeRaw">,
  videoId: string,
) {
  await db.$executeRaw`
    with renewed as (
      update "Video" set duration = null, "timeStamps" = null
      where id = ${videoId}
    )
    update "VideoProgress"
    set "positionSec" = 0, "durationSec" = null, "watchedRanges" = null
    where "videoId" = ${videoId}`;
}
