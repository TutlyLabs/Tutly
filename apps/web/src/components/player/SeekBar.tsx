"use client";

import { useRef, useState } from "react";

import { cn, formatDurationSeconds } from "@tutly/utils";
import {
  chapterAt,
  type Chapter,
  type ChapterPart,
} from "@tutly/utils/chapters";

import { usePlayer, usePlayerState } from "./context";

const STEP_SEC = 10;

/** One part per chapter. The bar itself never shows words over the picture. */
export function SeekBar({
  parts,
  chapters,
  pointedSec,
  onPoint,
}: {
  parts: ChapterPart[];
  chapters: readonly Chapter[];
  pointedSec: number | null;
  /** The second under the pointer, `null` when it leaves. */
  onPoint: (second: number | null, isTouch: boolean) => void;
}) {
  const player = usePlayer();
  const positionSec = usePlayerState((state) => state.positionSec);
  const lengthSec = usePlayerState((state) => state.lengthSec);
  const bar = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const shownSec = isDragging && pointedSec !== null ? pointedSec : positionSec;

  const secondAt = (event: React.PointerEvent) => {
    const { left, width } = bar.current!.getBoundingClientRect();
    const share = Math.min(1, Math.max(0, (event.clientX - left) / width));
    return share * lengthSec;
  };
  const point = (event: React.PointerEvent) =>
    onPoint(secondAt(event), event.pointerType === "touch");
  const leave = (event: React.PointerEvent) =>
    onPoint(null, event.pointerType === "touch");

  const onKeyDown = (event: React.KeyboardEvent) => {
    const to = {
      ArrowLeft: positionSec - STEP_SEC,
      ArrowDown: positionSec - STEP_SEC,
      ArrowRight: positionSec + STEP_SEC,
      ArrowUp: positionSec + STEP_SEC,
      PageDown: positionSec - 60,
      PageUp: positionSec + 60,
      Home: 0,
      End: lengthSec,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    player.seek(to);
  };

  const chapter = chapterAt(chapters, positionSec)?.title;
  const words = `${formatDurationSeconds(positionSec)} of ${formatDurationSeconds(lengthSec)}`;
  return (
    <div
      ref={bar}
      role="slider"
      tabIndex={0}
      aria-label="Place in the video"
      aria-valuemin={0}
      aria-valuemax={Math.round(lengthSec)}
      aria-valuenow={Math.round(positionSec)}
      aria-valuetext={chapter ? `${words}, ${chapter}` : words}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        if (event.button !== 0 || lengthSec <= 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        setIsDragging(true);
        point(event);
      }}
      onPointerMove={(event) => {
        if (lengthSec > 0) point(event);
      }}
      onPointerUp={(event) => {
        if (!isDragging) return;
        setIsDragging(false);
        player.seek(secondAt(event));
        if (event.pointerType === "touch") leave(event);
      }}
      onPointerCancel={(event) => {
        setIsDragging(false);
        leave(event);
      }}
      onPointerLeave={(event) => {
        if (!isDragging) leave(event);
      }}
      // The line is thin, the place to press is not.
      className="relative -my-3 flex cursor-pointer touch-none items-center gap-0.75 rounded-full py-3 outline-none focus-visible:ring-2 focus-visible:ring-white/80"
    >
      {(parts.length > 0 ? parts : [{ from: 0, until: 1, title: null }]).map(
        ({ from, until }) => {
          const isPointed =
            pointedSec !== null &&
            parts.length > 1 &&
            pointedSec >= from &&
            pointedSec < until;
          const share = (shownSec - from) / (until - from);
          return (
            <span
              key={from}
              style={{ flexGrow: until - from }}
              className={cn(
                "h-1.25 min-w-0.5 basis-0 overflow-hidden rounded-[3px] bg-white/22",
                isPointed && "h-2.25 rounded-[5px] bg-white/40",
              )}
            >
              <span
                style={{ width: `${Math.min(1, Math.max(0, share)) * 100}%` }}
                className="block h-full bg-white"
              />
            </span>
          );
        },
      )}
      {lengthSec > 0 && (
        <span
          style={{ left: `${Math.min(1, shownSec / lengthSec) * 100}%` }}
          className="pointer-events-none absolute -ml-1.5 size-3.25 rounded-full bg-white"
        />
      )}
    </div>
  );
}
