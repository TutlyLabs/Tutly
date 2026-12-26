"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";

import type { Timer } from "@/lib/focus/timer";
import { closeSmallWindow, useSmallWindow } from "@/lib/focus/small-window";

import { TimerButton } from "./TimerButton";
import { TimerRing } from "./TimerRing";
import { clockFace, shortName, smallWords } from "./words";

/** On top of other programs. It goes away together with the timer. */
export function WindowTimer({ timer }: { timer: Timer | null }) {
  const small = useSmallWindow();
  const isOver = timer === null;
  useEffect(() => {
    if (isOver && small) closeSmallWindow();
  }, [isOver, small]);
  if (!small || !timer) return null;
  const { phase, leftSec, share, session } = timer;
  return createPortal(
    <div className="bg-background text-foreground flex h-dvh items-center gap-3.5 px-4">
      <TimerRing size={46} width={5} share={share} isQuiet={phase !== "RUNS"} />
      <p className="min-w-0 flex-1 leading-[1.3]">
        <b className="block text-[1.375rem] font-[650] tracking-[-0.02em] tabular-nums">
          {clockFace(leftSec)}
        </b>
        <span className="text-muted-foreground block truncate text-sm">
          {phase === "RUNS" ? shortName(session.title) : smallWords(timer)}
        </span>
      </p>
      <TimerButton
        phase={phase}
        className="bg-foreground text-background size-10 [&_svg]:size-4.5"
      />
    </div>,
    small.document.body,
  );
}
