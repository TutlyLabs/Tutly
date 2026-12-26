import type { Db } from "@tutly/db";
import { roomPhase } from "@tutly/utils/rooms";

import type { RoomPerson } from "../../schemas/room";
import { PLAN_LIMITS } from "../../schemas/planner";

/** Longer than the time between two signs of an open page, see `stillHere`. */
export const HERE_MS = 150_000;

interface Seat {
  userId: string;
  hereAt: Date | null;
}

interface Session {
  userId: string;
  title: string;
  endsAt: Date | null;
  restSec: number;
  pausedAt: Date | null;
}

/** What they started in this room and what is not over yet, the last of each. */
export async function sessionsIn(
  db: Pick<Db, "focusSession">,
  roomIds: string[],
  userIds: string[],
  now: Date,
): Promise<(Session & { roomId: string | null })[]> {
  const longestMs = (PLAN_LIMITS.focusSec + PLAN_LIMITS.restSec) * 1000;
  const sessions = await db.focusSession.findMany({
    where: {
      roomId: { in: roomIds },
      userId: { in: userIds },
      deletedAt: null,
      closedAt: null,
      startedAt: { gte: new Date(now.getTime() - longestMs), lte: now },
    },
    orderBy: { startedAt: "desc" },
    select: {
      roomId: true,
      userId: true,
      title: true,
      endsAt: true,
      restSec: true,
      pausedAt: true,
    },
  });
  return sessions.filter(
    (one, index) =>
      sessions.findIndex(
        ({ userId, roomId }) => userId === one.userId && roomId === one.roomId,
      ) === index &&
      (one.pausedAt !== null ||
        roomPhase({ ...one, startedAt: null }, now) !== "READY"),
  );
}

/**
 * Whoever got up has no `hereAt`. A phone that lies on the desk with a dark
 * screen gives no sign, but its timer runs.
 */
export function isHere(
  { userId, hereAt }: Seat,
  sessions: readonly Session[],
  now: Date,
): boolean {
  if (!hereAt) return false;
  return (
    now.getTime() - hereAt.getTime() < HERE_MS ||
    sessions.some((one) => one.userId === userId && !one.pausedAt)
  );
}

export function seatOf(
  seat: Seat,
  sessions: readonly Session[],
  now: Date,
): Pick<RoomPerson, "seat" | "doing"> {
  if (!isHere(seat, sessions, now)) return { seat: "AWAY", doing: null };
  const own = sessions.find(({ userId }) => userId === seat.userId);
  if (!own) return { seat: "HERE", doing: null };
  const runs = !own.pausedAt && own.endsAt !== null && now < own.endsAt;
  return { seat: runs ? "FOCUS" : "BREAK", doing: own.title };
}

interface Member extends Seat {
  role: "ADMIN" | "MEMBER";
  hereSince: Date | null;
  joinedAt: Date;
}

/** Who made the room if they are there, otherwise who is there the longest. */
export function hostOf(
  members: readonly Member[],
  sessions: readonly Session[],
  now: Date,
): string {
  const since = ({ hereSince, joinedAt }: Member) =>
    (hereSince ?? joinedAt).getTime();
  const [first] = members
    .filter((member) => isHere(member, sessions, now))
    .sort(
      (a, b) =>
        Number(b.role === "ADMIN") - Number(a.role === "ADMIN") ||
        since(a) - since(b) ||
        a.userId.localeCompare(b.userId),
    );
  const maker = members.find(({ role }) => role === "ADMIN") ?? members[0];
  return (first ?? maker)?.userId ?? "";
}
