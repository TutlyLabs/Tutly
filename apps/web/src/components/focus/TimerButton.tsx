"use client";

import { Pause, Play, SkipForward } from "lucide-react";

import type { Phase } from "@/lib/focus/timer";
import { useFocusActions } from "@/lib/focus/use-focus";
import { cn } from "@tutly/utils";

/** The one thing one wants from a small timer: pause, go on, end the break. */
export function TimerButton({
  phase,
  className,
}: {
  phase: Phase;
  className?: string;
}) {
  const { pause, goOn, endRest, again } = useFocusActions();
  const [label, Icon, run] = {
    RUNS: ["Pause", Pause, pause] as const,
    PAUSED: ["Go on", Play, goOn] as const,
    REST: ["End the break", SkipForward, endRest] as const,
    READY: ["Start again", Play, again] as const,
  }[phase];
  return (
    <button
      type="button"
      aria-label={label}
      onClick={run}
      className={cn(
        "relative grid shrink-0 cursor-pointer place-items-center rounded-full",
        className,
      )}
    >
      <Icon className={phase === "REST" ? undefined : "fill-current"} />
    </button>
  );
}
