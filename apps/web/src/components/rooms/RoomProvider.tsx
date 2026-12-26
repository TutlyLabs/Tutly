"use client";

import { createContext, useContext, useEffect, useState } from "react";

import { cutRound, joinRound, timerOf, type Round } from "@/lib/focus/timer";
import { plusMs, useTimer } from "@/lib/focus/use-focus";
import { useSecond } from "@/lib/focus/use-second";
import { usePlan } from "@/lib/planner/PlannerProvider";
import type { News } from "@/lib/rooms/line";
import { openLine } from "@/lib/rooms/line";
import type { Seat } from "@/lib/rooms/seat";
import { changeSeat, seatNow, useSeat } from "@/lib/rooms/seat";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import type { RoomPhase } from "@tutly/utils/rooms";
import { roomPhase } from "@tutly/utils/rooms";
import { useOffline } from "@tutly/ui/use-offline";

export type OpenRoom = Extract<
  RouterOutputs["rooms"]["get"],
  { isClosed: false }
>;

/** Several changes at once, as at the start of a round, are asked for once. */
const TOGETHER_MS = 400;
const ASK_EVERY_MS = 15_000;
/** Clocks differ a little. */
const SLACK_MS = 5_000;

export const useRoom = (roomId: string | null, isLive = false) =>
  api.rooms.get.useQuery(
    { roomId: roomId ?? "" },
    {
      enabled: roomId !== null,
      refetchInterval: isLive ? false : ASK_EVERY_MS,
      retry: (count, { data }) =>
        count < 2 && data?.code !== "NOT_FOUND" && data?.code !== "FORBIDDEN",
    },
  );

interface Here {
  seat: Seat;
  room: OpenRoom | null;
  isLive: boolean;
}
const HereContext = createContext<Here | null>(null);

/** The room somebody sits in, on every page. */
export const useHere = () => useContext(HereContext);

/** Asks again as soon as something changes for anybody in the room. */
function useLive(roomId: string | null): boolean {
  const utils = api.useUtils();
  const isOffline = useOffline();
  const [live, setLive] = useState<string | null>(null);
  useEffect(() => {
    if (!roomId || isOffline) return;
    const news = new Set<News>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = () => {
      timer = undefined;
      if (news.has("room")) void utils.rooms.get.invalidate({ roomId });
      void utils.rooms.messages.invalidate({ roomId });
      news.clear();
    };
    const hangUp = openLine(roomId, {
      onNews: (one) => {
        news.add(one);
        timer ??= setTimeout(ask, TOGETHER_MS);
      },
      onLive: (isLive) => setLive(isLive ? roomId : null),
    });
    return () => {
      clearTimeout(timer);
      hangUp();
      setLive(null);
    };
  }, [roomId, isOffline, utils]);
  return live !== null && live === roomId;
}

/** The clock of the server, in steps of a second. */
export function useServerNow(isOn = true): Date {
  const { offset } = usePlan();
  return plusMs(useSecond(isOn), offset);
}

export const phaseOf = ({ timer }: OpenRoom, now: Date): RoomPhase =>
  timer ? roomPhase(timer, now) : "WAITING";

/** The own timer follows the one of everybody, once for each round. */
function useOwnTimer({ seat, room }: Here) {
  const { sessions, offset, change } = usePlan();
  const own = useTimer();
  const now = useServerNow(room !== null);
  const phase = room ? phaseOf(room, now) : null;
  const endsAt = room?.timer?.endsAt.getTime() ?? null;
  const restSec = room?.timer?.restSec ?? 0;
  const { roomId, task, round } = seat;
  const ownEnd =
    own?.session.roomId === roomId && own.phase === "RUNS"
      ? own.session.endsAt.getTime()
      : null;
  useEffect(() => {
    if (endsAt === null || phase === null) return;
    const at = plusMs(new Date(), offset);
    const current = timerOf(sessions, at);
    if (phase !== "RUNS") {
      // The host has ended it early.
      if (current && ownEnd !== null && ownEnd > at.getTime() + SLACK_MS)
        change(cutRound(current, restSec, at));
      return;
    }
    if (!task || round === endsAt) return;
    changeSeat({ round: endsAt });
    change(
      joinRound(
        current,
        task,
        { roomId, endsAt: new Date(endsAt), restSec },
        at,
      ),
    );
  }, [
    phase,
    endsAt,
    restSec,
    task,
    round,
    roomId,
    ownEnd,
    sessions,
    offset,
    change,
  ]);
}

function OwnTimer({ here }: { here: Here }) {
  useOwnTimer(here);
  return null;
}

export function RoomProvider({ children }: { children: React.ReactNode }) {
  const seat = useSeat();
  const isLive = useLive(seat?.roomId ?? null);
  const { data } = useRoom(seat?.roomId ?? null, isLive);
  const here = seat && {
    seat,
    room: data && !data.isClosed ? data : null,
    isLive,
  };
  return (
    <HereContext.Provider value={here}>
      {here && <OwnTimer here={here} />}
      {children}
    </HereContext.Provider>
  );
}

/** What one does alone in a round: another thing, a break, and back. */
export function useOwnRound(room: OpenRoom) {
  const { sessions, offset, change } = usePlan();
  const join = (task: NonNullable<Seat["task"]>) => {
    changeSeat({ task });
    const at = plusMs(new Date(), offset);
    const { timer, id } = room;
    if (!timer || roomPhase(timer, at) !== "RUNS") return;
    const round: Round = {
      roomId: id,
      endsAt: timer.endsAt,
      restSec: timer.restSec,
    };
    changeSeat({ round: timer.endsAt.getTime() });
    change(joinRound(timerOf(sessions, at), task, round, at));
  };
  return {
    join,
    /** After an own break, for what is left. */
    back: () => {
      const task = seatNow()?.task;
      if (task) join(task);
    },
  };
}
