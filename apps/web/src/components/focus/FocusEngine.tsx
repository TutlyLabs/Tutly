"use client";

import { useEffect } from "react";

import { isOtherSoundOn, watchOtherSound } from "@/lib/focus/other-sound";
import { useFocusSettings } from "@/lib/focus/settings";
import { settlePlan } from "@/lib/focus/settle-plan";
import { setSound, unlockSound } from "@/lib/focus/sound";
import type { Phase } from "@/lib/focus/timer";
import { useTimer } from "@/lib/focus/use-focus";
import { usePlan, usePlanStore } from "@/lib/planner/PlannerProvider";
import { api } from "@/trpc/react";

import { useHere, useServerNow } from "@/components/rooms/RoomProvider";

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

/** When a phase ends, and for what ended while Tutly was closed. */
function useSettle(phase: Phase | null) {
  const store = usePlanStore();
  const { sessions, isOffline } = usePlan();
  useEffect(() => {
    void settlePlan(store);
  }, [phase, sessions, isOffline, store]);
}

/** What has to happen on every page while the timer runs. */
export function FocusEngine() {
  const timer = useTimer();
  const { offset } = usePlan();
  const { sound: ownSound, volume } = useFocusSettings();
  const here = useHere();
  const phase = timer?.phase ?? null;
  const isRunning = phase === "RUNS";
  useProof(isRunning);
  useUnlock(timer !== null || here !== null);

  // In a room everybody hears the same, also without an own timer.
  const room = here?.room ?? null;
  const roomEnd = room?.timer?.endsAt.getTime() ?? 0;
  const now = useServerNow(room !== null).getTime();
  const isRound = now < roomEnd;
  const sound = here ? (room?.sound?.name ?? null) : ownSound;
  const since = room?.sound ? room.sound.at.getTime() - offset : undefined;

  useSettle(phase);
  useEffect(() => {
    if (timer) return watchOtherSound();
  }, [timer === null]); // eslint-disable-line react-hooks/exhaustive-deps

  // Asked again each second, because the timer moves each second.
  const isOn = here ? isRound : isRunning;
  const isQuiet = !isOn || sound === null || isOtherSoundOn();
  const until = isRunning ? timer?.until?.getTime() : isRound ? roomEnd : null;
  const end = until ? until - offset : null;
  useEffect(() => {
    setSound(
      isQuiet || !sound ? null : { name: sound, volume, since },
      end === null ? null : new Date(end),
    );
  }, [isQuiet, sound, volume, since, end]);

  return <WindowTimer timer={timer} />;
}
