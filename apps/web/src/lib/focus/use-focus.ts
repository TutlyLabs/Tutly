"use client";

import { useMemo } from "react";

import { haptics } from "@/lib/haptics";

import type { Changes } from "../planner/types";
import type { Task, Timer } from "./timer";
import { usePlan } from "../planner/PlannerProvider";
import { focusSettings } from "./settings";
import { unlockSound } from "./sound";
import {
  addTime,
  answer,
  end,
  endRest,
  goOn,
  openSession,
  pause,
  start,
  timerOf,
} from "./timer";
import { useSecond } from "./use-second";

/** A todo can say how long it takes; more than an hour needs a break. */
const LONGEST_MINUTES = 60;

/** The times of a session are those of the server, on every device. */
export const plusMs = (at: Date, ms: number) => new Date(at.getTime() + ms);

/** The timer that runs, renewed each second. `null` without one. */
export function useTimer(): Timer | null {
  const { sessions, offset } = usePlan();
  const now = useSecond(openSession(sessions) !== null);
  return timerOf(sessions, plusMs(now, offset));
}

export function useFocusActions() {
  const { sessions, offset, change } = usePlan();
  return useMemo(() => {
    const clock = () => plusMs(new Date(), offset);
    const act = (step: (timer: Timer, now: Date) => Changes) => () => {
      const now = clock();
      const timer = timerOf(sessions, now);
      if (!timer) return;
      void haptics.light();
      unlockSound();
      change(step(timer, now));
    };
    const begin = (task: Task, minutes = focusSettings().minutes) => {
      const now = clock();
      const { rest } = focusSettings();
      void haptics.light();
      // Browsers allow a sound only after a press like this one.
      unlockSound();
      change(start(timerOf(sessions, now), task, { minutes, rest }, now));
    };
    return {
      start(task: Task, minutes?: number | null) {
        const fits = minutes && minutes <= LONGEST_MINUTES;
        begin(task, fits ? minutes : undefined);
      },
      /** The same thing for the same time. */
      again() {
        const timer = timerOf(sessions, clock());
        if (!timer) return;
        const { forId, title, trackerId, lengthSec } = timer.session;
        begin({ forId, title, trackerId }, Math.round(lengthSec / 60));
      },
      pause: act(pause),
      goOn: act(goOn),
      addTime: act(addTime),
      end: act(end),
      endRest: act(endRest),
      answer: act(answer),
    };
  }, [sessions, offset, change]);
}
