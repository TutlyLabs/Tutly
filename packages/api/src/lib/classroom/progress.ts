import type { Progress } from "../../schemas/classroom";
import type { VideoFields } from "./video";
import { lengthOfRanges, parseRanges } from "./ranges";
import { DONE_SHARE } from "./save-progress";
import { reportsPosition } from "./video";

/** Closer to either end than this there is nothing worth resuming. */
const RESUME_MARGIN_SEC = 10;

interface ProgressFields extends VideoFields {
  duration: number | null;
  openedAt: Date | null;
  lastAt: Date | null;
  doneAt: Date | null;
  positionSec: number | null;
  /** The player's own figure: good enough to show, never to award. */
  durationSec: number | null;
  watchedRanges: unknown;
}

export function progressOf(row: ProgressFields): Progress {
  const { openedAt, lastAt, doneAt } = row;
  const visits = { openedAt, lastAt, doneAt };
  const byStudent = doneAt ? ("STUDENT" as const) : null;
  if (!reportsPosition(row))
    return { ...visits, doneBy: byStudent, resumeAtSec: null, percent: null };

  const position = row.positionSec ?? 0;
  const length = row.duration ?? row.durationSec ?? 0;
  const watched = lengthOfRanges(parseRanges(row.watchedRanges));
  const isWatched = length > 0 && watched >= length * DONE_SHARE;
  const canResume =
    position >= RESUME_MARGIN_SEC &&
    (length === 0 || position <= length - RESUME_MARGIN_SEC);
  // Rows from before the player reported what it played have a position only.
  const share = (watched || position) / length;
  return {
    ...visits,
    doneBy: doneAt && isWatched ? "PLAYER" : byStudent,
    resumeAtSec: canResume ? position : null,
    percent:
      openedAt && length > 0 ? Math.min(100, Math.round(share * 100)) : null,
  };
}
