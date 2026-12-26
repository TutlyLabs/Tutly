/** The calm sounds, which every device makes itself. */
export const ROOM_SOUNDS = ["rain", "river", "birds", "fan", "night"] as const;
export type RoomSound = (typeof ROOM_SOUNDS)[number];

export interface RoomTimer {
  startedAt: Date | null;
  endsAt: Date | null;
  restSec: number;
}

/** `READY`: the break is over, and nothing begins by itself. */
export type RoomPhase = "WAITING" | "RUNS" | "REST" | "READY";

/** Where the timer of a room is. The chat is open unless it runs. */
export function roomPhase(
  { endsAt, restSec }: RoomTimer,
  now: Date,
): RoomPhase {
  if (!endsAt) return "WAITING";
  if (now < endsAt) return "RUNS";
  return now.getTime() < endsAt.getTime() + restSec * 1000 ? "REST" : "READY";
}

const DAY_MS = 24 * 60 * 60_000;
const INDIA_MS = 330 * 60_000;
const [CLOSES, OPENS] = [22, 6];

/** From 10 pm to 6 am in India: when it is morning. By day `null`. */
export function nightUntil(now: Date): Date | null {
  const local = now.getTime() + INDIA_MS;
  const midnight = Math.floor(local / DAY_MS) * DAY_MS;
  const hour = (local - midnight) / 3_600_000;
  if (hour >= OPENS && hour < CLOSES) return null;
  const morning = midnight + (hour < OPENS ? 0 : DAY_MS) + OPENS * 3_600_000;
  return new Date(morning - INDIA_MS);
}
