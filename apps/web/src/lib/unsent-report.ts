import type { WatchReport } from "./watch-tracker";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

interface Unsent {
  at: number;
  report: WatchReport;
}

/** Holds a report until the server has it, for when the page is closed first. */
export function unsentReport(
  userId: string,
  videoId: string,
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
      quietly(() => store().setItem(key, JSON.stringify({ at, report }))),
    drop: () => quietly(() => store().removeItem(key)),
    /** `null` when the server has had a report since. */
    newerThan: (lastAt: Date | null) =>
      quietly(() => {
        const { at, report } = JSON.parse(store().getItem(key) ?? "") as Unsent;
        return at > (lastAt?.getTime() ?? 0) ? report : null;
      }),
  };
}
