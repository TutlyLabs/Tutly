import { useCallback, useEffect, useState } from "react";

import type { PlayerState, WatchReport } from "@/lib/watch-tracker";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import { unsentReport } from "@/lib/unsent-report";
import { createWatchTracker } from "@/lib/watch-tracker";
import { api, saveWhileLeaving } from "@/trpc/react";

/** Closer to either end than this there is nothing worth resuming. */
const MARGIN_SEC = 10;

function placeToStart(
  last: { positionSec: number; durationSec?: number | null } | null,
) {
  if (!last || last.positionSec < MARGIN_SEC) return null;
  const { positionSec, durationSec } = last;
  if (durationSec && positionSec > durationSec - MARGIN_SEC) return null;
  return positionSec;
}

/**
 * Saves the place in a video about once a minute, on pausing and on leaving.
 * Call `update` on every time update of the player and `flush` when it stops.
 * `startAtSec` is where to begin, `undefined` until that is known. Leave the
 * video out for an embed that reports nothing, and give the player a `key`, so
 * that another video starts afresh. `link` is what is being played.
 */
export function useWatchProgress(videoId: string | undefined, link: string) {
  const userId = useAuthSession().user?.id;
  const utils = api.useUtils();
  const { data: saved, isFetching } = api.videos.getProgress.useQuery(
    { videoId: videoId ?? "" },
    { enabled: Boolean(videoId), staleTime: 60_000 },
  );
  // Fails at once when offline, so that the next report can carry it along.
  const { mutateAsync } = api.videos.saveProgress.useMutation({
    networkMode: "always",
    // Nothing is lost, so nobody is told.
    onError: () => undefined,
  });
  const [tracker] = useState(() => createWatchTracker());

  const send = useCallback(
    (report: WatchReport | null, isLeaving = false) => {
      if (!report || !videoId || !userId) return;
      const unsent = unsentReport(userId, videoId, link);
      const input = { videoId, ...report };
      unsent.keep(report);
      const sent: Promise<unknown> = isLeaving
        ? saveWhileLeaving(input)
        : mutateAsync(input);
      sent.then(
        () => {
          unsent.drop();
          const { positionSec, durationSec = null } = report;
          utils.videos.getProgress.setData({ videoId }, (last) => ({
            completedAt: last?.completedAt ?? null,
            watched: [...(last?.watched ?? []), ...report.seen],
            positionSec,
            durationSec,
            updatedAt: new Date(),
          }));
        },
        () => tracker.putBack(report),
      );
    },
    [link, mutateAsync, tracker, userId, utils, videoId],
  );

  useEffect(() => {
    const leave = () => send(tracker.flush(), true);
    const hide = () => {
      if (document.visibilityState === "hidden") leave();
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", leave);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [send, tracker]);

  const [start, setStart] = useState<{
    atSec: number | null;
    /** Never reached the server the last time. */
    missed: WatchReport | null;
  }>();
  if (!start && videoId && userId && !isFetching) {
    const last = saved ?? null;
    const missed = unsentReport(userId, videoId, link).missedBy(last);
    setStart({ missed, atSec: placeToStart(missed ?? last) });
  }
  useEffect(() => {
    send(start?.missed ?? null);
  }, [send, start]);

  return {
    startAtSec: start?.atSec,
    update: useCallback(
      (state: PlayerState) => send(tracker.update(state)),
      [send, tracker],
    ),
    flush: useCallback(() => send(tracker.flush()), [send, tracker]),
  };
}
