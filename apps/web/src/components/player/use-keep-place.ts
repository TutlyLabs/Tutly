import { useEffect } from "react";

import { useWatchProgress } from "@/hooks/use-watch-progress";

import type { Player } from "./player-store";

/** Saves the place while the video plays, and says where to start. */
export function useKeepPlace(
  player: Player,
  videoId: string | undefined,
  link: string,
) {
  const { startAtSec, update, flush } = useWatchProgress(videoId, link);

  useEffect(() => {
    let wasPlaying = false;
    return player.subscribe(() => {
      const state = player.getState();
      if (!state.hasStarted) return;
      const { positionSec, lengthSec, isPlaying } = state;
      update({ positionSec, durationSec: lengthSec, isPlaying });
      if (wasPlaying && !isPlaying) flush();
      wasPlaying = isPlaying;
    });
  }, [flush, player, update]);

  return startAtSec;
}
