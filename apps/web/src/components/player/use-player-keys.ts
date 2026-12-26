import { useEffect } from "react";

import type { Chapter } from "@tutly/utils/chapters";

import type { Player } from "./player-store";

const SKIP_SEC = 10;

type Target = Partial<Pick<HTMLElement, "closest" | "isContentEditable">>;

const isInside = (target: EventTarget | null, selector: string) =>
  Boolean((target as Target | null)?.closest?.(selector));

/** Nobody wants to pause the video while they write. */
export const isTyping = (target: EventTarget | null) =>
  (target as Target | null)?.isContentEditable === true ||
  isInside(target, "input, textarea, select, [role=dialog]");

/** A focused button or link keeps its own Space and Enter. */
const ownsSpace = (target: EventTarget | null) =>
  isInside(target, "button, a, summary, [role=tab], [role=radio]");

export function handlePlayerKey(
  event: KeyboardEvent,
  player: Player,
  chapters: readonly Chapter[],
  onFull: () => void,
) {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey)
    return;
  if (isTyping(event.target)) return;
  const { positionSec } = player.getState();
  const nextChapter = chapters.find(({ at }) => at > positionSec + 1);
  const act = {
    " ": ownsSpace(event.target) ? undefined : player.toggle,
    k: player.toggle,
    ArrowLeft: () => player.skip(-SKIP_SEC),
    ArrowRight: () => player.skip(SKIP_SEC),
    c: nextChapter && (() => player.seek(nextChapter.at)),
    m: player.toggleMuted,
    f: onFull,
  }[event.key.length === 1 ? event.key.toLowerCase() : event.key];
  if (!act) return;
  event.preventDefault();
  act();
}

/** Space or K, arrows, C, M and F, while nobody types. */
export function usePlayerKeys(
  player: Player,
  chapters: readonly Chapter[],
  onFull: () => void,
) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (player.can("play")) handlePlayerKey(event, player, chapters, onFull);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [chapters, onFull, player]);
}
