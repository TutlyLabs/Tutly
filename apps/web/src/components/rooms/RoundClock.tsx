"use client";

import { TimerRing } from "@/components/focus/TimerRing";
import { clockFace } from "@/components/focus/words";
import { untilWords } from "@/lib/rooms/words";
import { timeOfDay } from "@/lib/when";

import type { OpenRoom } from "./RoomProvider";
import { phaseOf, useServerNow } from "./RoomProvider";

function faceOf(room: OpenRoom, minutes: number, now: Date) {
  const { timer, startsAt } = room;
  const phase = phaseOf(room, now);
  const left = (end: number) => Math.ceil((end - now.getTime()) / 1000);
  if (timer && phase === "RUNS") {
    const { startedAt, endsAt } = timer;
    const whole = (endsAt.getTime() - startedAt.getTime()) / 1000;
    const leftSec = left(endsAt.getTime());
    return {
      words: clockFace(leftSec),
      small: `until ${timeOfDay(endsAt)}`,
      share: 1 - leftSec / whole,
    };
  }
  if (timer && phase === "REST") {
    const leftSec = left(timer.endsAt.getTime() + timer.restSec * 1000);
    return {
      words: clockFace(leftSec),
      small: "break",
      share: 1 - leftSec / timer.restSec,
      isQuiet: true,
    };
  }
  if (startsAt && startsAt > now)
    return {
      words: timeOfDay(startsAt),
      small: untilWords(startsAt, now),
      share: 0,
    };
  return {
    words: `${minutes} min`,
    small: phase === "READY" ? "the break is over" : "when you like",
    share: 0,
  };
}

/** One timer for everybody. */
export function RoundClock({
  room,
  minutes,
}: {
  room: OpenRoom;
  /** Of the next round. */
  minutes: number;
}) {
  const { words, small, share, isQuiet } = faceOf(
    room,
    minutes,
    useServerNow(),
  );
  return (
    <TimerRing
      size={188}
      width={9}
      share={share}
      isQuiet={isQuiet}
      className="max-md:[zoom:.82]"
    >
      <span role="timer" className="block leading-[1.3]">
        <b className="block text-[1.625rem] font-[650] tracking-[-0.02em] tabular-nums">
          {words}
        </b>
        <span className="text-muted-foreground text-[0.90625rem]">{small}</span>
      </span>
    </TimerRing>
  );
}
