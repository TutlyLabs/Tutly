export interface WatchReport {
  positionSec: number;
  durationSec?: number;
  /** Real playing time since the previous report. */
  playedSec: number;
  /** The parts of the video that were played, from and until. */
  seen: [number, number][];
}

export interface PlayerState {
  positionSec: number;
  durationSec?: number;
  isPlaying: boolean;
}

const REPORT_EVERY_MS = 60_000;
/** Fastest playback speed, with room for uneven timers. */
const MAX_SPEED = 2.5;
const SLACK_SEC = 1.5;

/**
 * Turns what a player says into few reports: `update` returns one a minute
 * while it plays, `flush` what is left on pausing or leaving, both `null` when
 * there is nothing to send. Parts that were skipped are left out.
 */
export function createWatchTracker(clock: () => number = Date.now) {
  let seen: [number, number][] = [];
  let part: [number, number] | null = null;
  let playedMs = 0;
  let last: { state: PlayerState; at: number } | null = null;
  let sentAt = clock();
  let sentPosition: number | null = null;

  const closePart = () => {
    if (part) {
      const [from, until] = [Math.floor(part[0]), Math.floor(part[1])];
      if (until > from) seen.push([from, until]);
      // The fraction that was cut off belongs to the next part.
      part = [until, part[1]];
    }
  };

  const flush = (): WatchReport | null => {
    if (!last) return null;
    closePart();
    const positionSec = Math.floor(last.state.positionSec);
    const { durationSec } = last.state;
    sentAt = clock();
    if (seen.length === 0 && positionSec === (sentPosition ?? 0)) return null;
    sentPosition = positionSec;
    const report: WatchReport = {
      positionSec,
      playedSec: Math.round(playedMs / 1000),
      // More than this means jumping about; the longest parts say the most.
      seen: seen
        .sort((a, b) => b[1] - b[0] - (a[1] - a[0]))
        .slice(0, 50)
        .sort((a, b) => a[0] - b[0]),
    };
    if (durationSec && Number.isFinite(durationSec) && durationSec > 0)
      report.durationSec = Math.floor(durationSec);
    seen = [];
    playedMs = 0;
    return report;
  };

  /** Call on every time update of the player. */
  const update = (state: PlayerState): WatchReport | null => {
    // Moving to the saved place before the first play is nothing new.
    if (!last && !state.isPlaying) return null;
    const at = clock();
    if (last?.state.isPlaying) {
      const passedSec = (at - last.at) / 1000;
      const moved = state.positionSec - last.state.positionSec;
      if (moved >= 0 && moved <= passedSec * MAX_SPEED + SLACK_SEC) {
        part ??= [last.state.positionSec, last.state.positionSec];
        part[1] = state.positionSec;
        if (moved > 0) playedMs += at - last.at;
      } else {
        closePart();
        part = null;
      }
    } else if (last && last.state.positionSec !== state.positionSec) {
      closePart();
      part = null;
    }
    last = { state, at };
    return at - sentAt >= REPORT_EVERY_MS ? flush() : null;
  };

  /** For a report that did not arrive: the next one carries it along. */
  const putBack = (report: WatchReport) => {
    seen.push(...report.seen);
    playedMs += report.playedSec * 1000;
    sentPosition = null;
  };

  return { update, flush, putBack };
}
