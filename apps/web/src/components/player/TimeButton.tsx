"use client";

import { cn, formatDurationSeconds } from "@tutly/utils";

import { useOptionalPlayer } from "./context";

const CHIP =
  "bg-soft rounded-[7px] px-1.75 py-0.5 text-[0.84375rem] font-semibold tabular-nums";

/** A moment of the video: jumps there, or only names it. */
export function TimeButton({
  second,
  canJump,
  className,
}: {
  second: number;
  canJump: boolean;
  className?: string;
}) {
  const player = useOptionalPlayer();
  const time = formatDurationSeconds(second);
  if (!player || !canJump) {
    return <time className={cn(CHIP, className)}>{time}</time>;
  }
  return (
    <button
      type="button"
      aria-label={`Go to ${time}`}
      onClick={() => player.jumpTo(second)}
      className={cn(CHIP, "hover:bg-track cursor-pointer", className)}
    >
      {time}
    </button>
  );
}
