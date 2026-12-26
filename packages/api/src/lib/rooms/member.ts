import { TRPCError } from "@trpc/server";

import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";
import { moduleEnabled } from "@tutly/auth/modules";
import { nightUntil, roomPhase } from "@tutly/utils/rooms";

import type { RoomClosed } from "../../schemas/room";
import { isUnder18 } from "../profile/audience";

export type Me = Pick<SessionUser, "id" | "organizationId"> & {
  organization?: { modules?: unknown } | null;
};
type Reader = Pick<Db, "groupMember" | "profile">;

/** The same words for a room that does not exist and for one of others. */
export const notFound = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Room not found" });

/** Rooms are closed at night for students under 18, unless the college says so. */
export async function closedFor(
  db: Pick<Db, "profile">,
  me: Me,
  now: Date,
): Promise<RoomClosed | null> {
  const opensAt = nightUntil(now);
  if (!opensAt || moduleEnabled(me.organization, "rooms_at_night")) return null;
  const profile = await db.profile.findUnique({
    where: { userId: me.id },
    select: { dateOfBirth: true },
  });
  const born = profile?.dateOfBirth ?? null;
  if (born && !isUnder18(born, now)) return null;
  return { opensAt, isAgeKnown: born !== null };
}

export async function requireOpen(
  db: Pick<Db, "profile">,
  me: Me,
  now: Date,
): Promise<void> {
  if (await closedFor(db, me, now))
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Rooms open again at 6:00 am",
    });
}

/** Being in the room is the only key to it, also for staff. */
export async function requireMember(
  db: Pick<Db, "groupMember">,
  userId: string,
  roomId: string,
) {
  const member = await db.groupMember.findUnique({
    where: {
      groupId_userId: { groupId: roomId, userId },
      group: { type: "ROOM", archivedAt: null },
    },
    select: {
      id: true,
      role: true,
      hereAt: true,
      group: { select: { name: true, room: true } },
    },
  });
  if (!member?.group.room) throw notFound();
  const { room, name } = member.group;
  const { id, hereAt } = member;
  return { id, hereAt, isMaker: member.role === "ADMIN", name, room };
}

/** The chat is closed while the timer runs, for everything one can do in it. */
export async function requireChat(
  db: Reader,
  me: Me,
  roomId: string,
  now: Date,
) {
  const member = await requireMember(db, me.id, roomId);
  await requireOpen(db, me, now);
  if (roomPhase(member.room, now) === "RUNS")
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "The chat opens in the break",
    });
  return member;
}
