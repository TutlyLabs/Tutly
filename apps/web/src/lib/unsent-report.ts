import type { WatchReport } from "./watch-tracker";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

interface Unsent {
  at: number;
  link: string;
  report: WatchReport;
}

/**
 * Holds a report until the server has it, for when the page is closed first.
 * `link` tells recordings apart, because staff can replace one within a class.
 */
export function unsentReport(
  userId: string,
  videoId: string,
  link: string,
  store: () => Store = () => window.localStorage,
) {
  const key = `tutly:watch:${userId}:${videoId}`;
  // Storage can be full or blocked; the server's copy is then the only one.
  const quietly = <T>(run: () => T) => {
    try {
      return run();
    } catch {
      return null;
    }
  };
  return {
    keep: (report: WatchReport, at = Date.now()) =>
      quietly(() => store().setItem(key, JSON.stringify({ at, link, report }))),
    drop: () => quietly(() => store().removeItem(key)),
    /** What the server never got, compared with the place it has saved. */
    missedBy: (saved: { positionSec: number; updatedAt: Date } | null) =>
      quietly(() => {
        const kept = JSON.parse(store().getItem(key) ?? "") as Unsent;
        // Opening the class sets the time of a row that has no position yet.
        const hasArrived =
          saved !== null &&
          saved.positionSec > 0 &&
          (saved.positionSec === kept.report.positionSec ||
            saved.updatedAt.getTime() >= kept.at);
        if (kept.link === link && !hasArrived) return kept.report;
        store().removeItem(key);
        return null;
      }),
  };
}
