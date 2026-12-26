import { useSyncExternalStore } from "react";

import type { Task } from "../focus/timer";

/** Where somebody sits, on every page and after a reload. */
export interface Seat {
  roomId: string;
  /** Chosen in the room, because the others see its name. */
  task: Task | null;
  /** The end of the round the own timer was started for, once for each. */
  round: number | null;
}

const KEY = "tutly:room";

function read(): Seat | null {
  try {
    const seat = JSON.parse(localStorage.getItem(KEY) ?? "null") as Seat | null;
    return typeof seat?.roomId === "string" ? seat : null;
  } catch {
    return null;
  }
}

let current: Seat | null | undefined;
const listeners = new Set<() => void>();
const publish = () => listeners.forEach((listener) => listener());

const hear = ({ key }: StorageEvent) => {
  if (key !== KEY) return;
  current = undefined;
  publish();
};

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", hear);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", hear);
  };
}

export function seatNow(): Seat | null {
  if (current === undefined) current = read();
  return current;
}

export const useSeat = () =>
  useSyncExternalStore(subscribe, seatNow, () => null);

function keep(seat: Seat | null) {
  current = seat;
  try {
    if (seat) localStorage.setItem(KEY, JSON.stringify(seat));
    else localStorage.removeItem(KEY);
  } catch {
    // It holds until the page is closed.
  }
  publish();
}

export function takeSeat(roomId: string) {
  if (seatNow()?.roomId !== roomId) keep({ roomId, task: null, round: null });
}

export function changeSeat(change: Partial<Pick<Seat, "task" | "round">>) {
  const seat = seatNow();
  if (seat) keep({ ...seat, ...change });
}

/** Without a room only when it is this one. */
export function leaveSeat(roomId?: string) {
  if (!roomId || seatNow()?.roomId === roomId) keep(null);
}
