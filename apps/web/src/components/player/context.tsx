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
