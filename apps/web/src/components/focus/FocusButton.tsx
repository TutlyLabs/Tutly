"use client";

import { Play, Timer } from "lucide-react";

import type { Task } from "@/lib/focus/timer";
import { minutesFor } from "@/lib/focus/timer";
import { useFocusActions, useTimer } from "@/lib/focus/use-focus";
import { useHasPlan, usePlan } from "@/lib/planner/PlannerProvider";
import { minuteWords } from "@/components/plan/words";
import { Button } from "@tutly/ui/button";

/** True while the timer is about this one, also in its break. */
export const useIsFocus = (forId: string) =>
  useTimer()?.session.forId === forId;

/** One press starts it, because what it is for is known. */
export function FocusButton({
  task,
  minutes,
  icon = "play",
  label = "Focus",
  onStart,
  ...props
}: {
  task: Task;
  /** How long the todo is meant to take. */
  minutes?: number | null;
  icon?: "play" | "timer";
  label?: string;
  onStart?: () => void;
} & Omit<React.ComponentProps<typeof Button>, "onClick" | "children">) {
  const { start } = useFocusActions();
  const isOn = useIsFocus(task.forId);
  return (
    <Button
      disabled={isOn}
      {...props}
      onClick={() => {
        start(task, minutes);
        onStart?.();
      }}
    >
      {icon === "play" ? <Play className="fill-current" /> : <Timer />}
      {isOn ? "Running" : label}
    </Button>
  );
}

/** For pages that staff see as well. */
export function StudentFocusButton(
  props: React.ComponentProps<typeof FocusButton>,
) {
  return useHasPlan() ? <FocusButton {...props} /> : null;
}

/** "50 min with the timer", once there is something. */
export function FocusTime({ forId }: { forId: string }) {
  const { sessions } = usePlan();
  const minutes = minutesFor(sessions, forId, new Date());
  if (minutes === 0) return null;
  return (
    <span className="text-muted-foreground text-small">
      {minuteWords(minutes)} of focus
    </span>
  );
}
