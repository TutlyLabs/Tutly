"use client";

import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
} from "react";

import type { Player, PlayerState } from "./player-store";

const PlayerContext = createContext<Player | null>(null);

export const PlayerProvider = PlayerContext.Provider;

export function usePlayer() {
  const player = useContext(PlayerContext);
  if (!player) throw new Error("usePlayer needs a PlayerProvider");
  return player;
}

/** `null` outside a page with a video. */
export const useOptionalPlayer = () => useContext(PlayerContext);

/** Draws again only when the selected value changes. */
export function usePlayerState<T extends string | number | boolean | null>(
  select: (state: PlayerState) => T,
): T {
  const player = usePlayer();
  const read = useCallback(() => select(player.getState()), [player, select]);
  return useSyncExternalStore(player.subscribe, read, read);
}

const nothing = () => () => undefined;

/** The second that plays now. 0 without a player, or when nobody asks. */
export function useSecond(isWanted: boolean) {
  const player = useOptionalPlayer();
  const from = isWanted ? player : null;
  const read = useCallback(
    () => Math.floor(from?.getState().positionSec ?? 0),
    [from],
  );
  return useSyncExternalStore(from?.subscribe ?? nothing, read, read);
}
