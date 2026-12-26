"use client";

import { useEffect } from "react";

import { isOtherSoundOn, watchOtherSound } from "@/lib/focus/other-sound";
import { useFocusSettings } from "@/lib/focus/settings";
import { setSound, unlockSound } from "@/lib/focus/sound";
import { settle } from "@/lib/focus/timer";
import { plusMs, useTimer } from "@/lib/focus/use-focus";
import { usePlan } from "@/lib/planner/PlannerProvider";
import { api } from "@/trpc/react";

import { WindowTimer } from "./WindowTimer";

const PROVE_EVERY_MS = 60_000;

/** Says once a minute that Tutly is in view. The server measures the time. */
function useProof(isRunning: boolean) {
  const { mutate } = api.planner.focusOpen.useMutation({
    // The next minute tries again.
    onError: () => undefined,
  });
  useEffect(() => {
    if (!isRunning) return;
    const tell = () => {
      if (!document.hidden) mutate();
    };
    // The session itself has to be there first.
    const first = setTimeout(tell, 2_000);
    const timer = setInterval(tell, PROVE_EVERY_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [isRunning, mutate]);
}

/** After a reload nothing may sound before the first press. */
function useUnlock(isOn: boolean) {
  useEffect(() => {
    if (!isOn) return;
    const unlock = () => unlockSound();
    const once = { once: true, capture: true };
    document.addEventListener("pointerdown", unlock, once);
    document.addEventListener("keydown", unlock, once);
    return () => {
      document.removeEventListener("pointerdown", unlock, once);
      document.removeEventListener("keydown", unlock, once);
    };
  }, [isOn]);
}

/** What has to happen on every page while the timer runs. */
export function FocusEngine() {
  const timer = useTimer();
  const { sessions, offset, change } = usePlan();
  const { sound, volume } = useFocusSettings();
  const phase = timer?.phase ?? null;
  const isRunning = phase === "RUNS";
  useProof(isRunning);
  useUnlock(timer !== null);

  // When a phase ends, and for what ended while Tutly was closed.
  useEffect(() => {
    const due = settle(sessions, plusMs(new Date(), offset));
    if (due.sessions?.length) change(due);
  }, [phase, sessions, offset, change]);

  useEffect(() => {
    if (timer) return watchOtherSound();
  }, [timer === null]); // eslint-disable-line react-hooks/exhaustive-deps

  // Asked again each second, because the timer moves each second.
  const isQuiet = !isRunning || sound === null || isOtherSoundOn();
  const end = isRunning && timer.until ? timer.until.getTime() - offset : null;
  useEffect(() => {
    setSound(
      isQuiet || !sound ? null : { name: sound, volume },
      end === null ? null : new Date(end),
    );
  }, [isQuiet, sound, volume, end]);

  return <WindowTimer timer={timer} />;
}
