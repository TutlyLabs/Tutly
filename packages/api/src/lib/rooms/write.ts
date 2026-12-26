import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import type { RoomSound } from "@tutly/utils/rooms";
import { roomPhase } from "@tutly/utils/rooms";

import type { ChangeRoom, MakeRoom, PlanRoom } from "../../schemas/room";
import type { Transaction } from "../idempotency";
import type { Me } from "./member";
import { ROOM_LIMITS } from "../../schemas/room";
import { holdLock, withLock } from "../idempotency";
import { keepNewKey } from "../share-key";
import { notFound, requireMember, requireOpen } from "./member";
import { HERE_MS, hostOf, sessionsIn } from "./people";
import { noteGone } from "./stays";

const LINK_MS = 24 * 60 * 60_000;

/** A link works for a day, counted from when they meet. */
const linkEnd = (startsAt: Date | null, now: Date) =>
  new Date(Math.max(startsAt?.getTime() ?? 0, now.getTime()) + LINK_MS);

/** Everything that depends on who is in a room waits for its turn. */
export const inRoom = <T>(
  db: Db,
  roomId: string,
  work: (tx: Transaction) => Promise<T>,
) => withLock(db, ["room", roomId], work);

/** Holds the rooms of a person, so two at once do not go over the limit. */
export async function requireSpace(tx: Transaction, userId: string) {
  await holdLock(tx, ["rooms of", userId]);
  const rooms = await tx.groupMember.count({
    where: { userId, group: { type: "ROOM", archivedAt: null } },
  });
  if (rooms >= ROOM_LIMITS.rooms)
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: `You are in ${ROOM_LIMITS.rooms} rooms. Leave one to add another.`,
    });
}

export async function makeRoom(
  db: Db,
  { id: userId, organizationId }: Me,
  { id, name, purpose, startsAt }: MakeRoom & { id?: string },
  now = new Date(),
): Promise<{ id: string; key: string }> {
  if (id) {
    const made = await db.groupMember.findFirst({
      where: { userId, groupId: id },
      select: { group: { select: { room: { select: { shareKey: true } } } } },
    });
    if (made?.group.room) return { id, key: made.group.room.shareKey };
  }
  let roomId = "";
  const key = await keepNewKey(name, (shareKey) =>
    db.$transaction(async (tx) => {
      await requireSpace(tx, userId);
      const group = await tx.chatGroup.create({
        data: {
          id,
          name,
          type: "ROOM",
          organizationId,
          createdById: userId,
          members: { create: { userId, role: "ADMIN", coming: true } },
          room: {
            create: {
              shareKey,
              purpose,
              startsAt,
              linkEndsAt: linkEnd(startsAt, now),
            },
          },
        },
        select: { id: true },
      });
      roomId = group.id;
    }),
  );
  return { id: roomId, key };
}

/** The next time they meet. Everybody is asked again. */
export async function planRoom(
  db: Db,
  me: Me,
  { roomId, purpose, startsAt }: PlanRoom,
  now = new Date(),
) {
  await requireMember(db, me.id, roomId);
  await inRoom(db, roomId, async (tx) => {
    await tx.groupMember.updateMany({
      where: { groupId: roomId, userId: { not: me.id } },
      data: { coming: null },
    });
    await tx.groupMember.updateMany({
      where: { groupId: roomId, userId: me.id },
      data: { coming: true },
    });
    await tx.room.update({
      where: { groupId: roomId },
      data: { purpose, startsAt },
    });
    await touch(tx, roomId, now);
  });
  await renewLink(db, me, roomId, now);
}

const touch = (tx: Transaction, roomId: string, now: Date) =>
  tx.chatGroup.update({ where: { id: roomId }, data: { updatedAt: now } });

/** An old link stays dead: whoever kept it needs the new one. */
export async function renewLink(
  db: Db,
  me: Me,
  roomId: string,
  now = new Date(),
): Promise<{ key: string; endsAt: Date }> {
  const { name, room } = await requireMember(db, me.id, roomId);
  const endsAt = linkEnd(room.startsAt, now);
  const isOver = room.linkEndsAt <= now;
  const store = (key: string) =>
    db.room.update({
      where: { groupId: roomId },
      data: { shareKey: key, linkEndsAt: endsAt },
    });
  if (isOver) return { key: await keepNewKey(name, store), endsAt };
  await store(room.shareKey);
  return { key: room.shareKey, endsAt };
}

export async function changeRoom(
  db: Db,
  me: Me,
  { roomId, name, goalHours }: ChangeRoom,
) {
  const { isMaker } = await requireMember(db, me.id, roomId);
  if (!isMaker) throw onlyHost();
  if (name)
    await db.chatGroup.update({ where: { id: roomId }, data: { name } });
  if (goalHours)
    await db.room.update({ where: { groupId: roomId }, data: { goalHours } });
}

const onlyHost = () =>
  new TRPCError({
    code: "FORBIDDEN",
    message: "Only the host of the room can do this",
  });

async function requireHost(
  tx: Transaction,
  userId: string,
  roomId: string,
  now: Date,
) {
  const members = await tx.groupMember.findMany({
    where: { groupId: roomId },
    select: {
      userId: true,
      role: true,
      hereAt: true,
      hereSince: true,
      joinedAt: true,
    },
  });
  const ids = members.map((member) => member.userId);
  const sessions = await sessionsIn(tx, [roomId], ids, now);
  if (hostOf(members, sessions, now) !== userId) throw onlyHost();
}

/**
 * One can sit in one room only. `isNew` when the others do not see them there
 * yet: a page connects again every few minutes, and that is no news.
 */
export async function sitDown(
  db: Db,
  me: Me,
  roomId: string,
  now = new Date(),
): Promise<{ isNew: boolean; left: string[] }> {
  const { id, hereAt } = await requireMember(db, me.id, roomId);
  await requireOpen(db, me, now);
  const isNew = !hereAt || now.getTime() - hereAt.getTime() >= HERE_MS;
  await db.groupMember.update({
    where: { id },
    data: { hereAt: now, ...(isNew && { hereSince: now }) },
  });
  const left = isNew
    ? await db.groupMember.updateManyAndReturn({
        where: {
          userId: me.id,
          id: { not: id },
          hereAt: { not: null },
          group: { type: "ROOM" },
        },
        data: { hereAt: null, hereSince: null },
        select: { groupId: true },
      })
    : [];
  return { isNew, left: left.map(({ groupId }) => groupId) };
}

/** Without a word to the others. The person still belongs to the room. */
export async function getUp(db: Db, me: Me, roomId: string) {
  const { id } = await requireMember(db, me.id, roomId);
  await db.groupMember.update({
    where: { id },
    data: { hereAt: null, hereSince: null },
  });
}

export async function startRoom(
  db: Db,
  me: Me,
  { roomId, minutes, rest }: { roomId: string; minutes: number; rest: number },
  now = new Date(),
) {
  const { room } = await requireMember(db, me.id, roomId);
  await requireOpen(db, me, now);
  if (roomPhase(room, now) === "RUNS") return;
  await inRoom(db, roomId, async (tx) => {
    await requireHost(tx, me.id, roomId, now);
    // Two presses at once start it once.
    await tx.room.updateMany({
      where: {
        groupId: roomId,
        OR: [{ endsAt: null }, { endsAt: { lte: now } }],
      },
      data: {
        startedAt: now,
        endsAt: new Date(now.getTime() + minutes * 60_000),
        restSec: rest * 60,
      },
    });
    await touch(tx, roomId, now);
  });
}

/** The break begins now. What everybody has worked is theirs. */
export async function endRoom(
  db: Db,
  me: Me,
  roomId: string,
  now = new Date(),
) {
  await requireMember(db, me.id, roomId);
  await inRoom(db, roomId, async (tx) => {
    await requireHost(tx, me.id, roomId, now);
    await tx.room.updateMany({
      where: { groupId: roomId, endsAt: { gt: now } },
      data: { endsAt: now },
    });
  });
}

export async function setSound(
  db: Db,
  me: Me,
  roomId: string,
  sound: RoomSound | null,
  now = new Date(),
) {
  await requireMember(db, me.id, roomId);
  await requireOpen(db, me, now);
  await db.room.update({
    where: { groupId: roomId },
    data: { sound, soundAt: sound && now },
  });
}

/** For good. The oldest member keeps the room, and the last one closes it. */
export async function leaveRoom(db: Db, me: Me, roomId: string) {
  await requireMember(db, me.id, roomId);
  await inRoom(db, roomId, async (tx) => {
    const { isMaker } = await requireMember(tx, me.id, roomId);
    await noteGone(tx, roomId, me.id, me.id);
    const next = await tx.groupMember.findFirst({
      where: { groupId: roomId },
      orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
      select: { id: true },
    });
    // Not deleted, because it can be reported for some time.
    if (!next)
      await tx.chatGroup.update({
        where: { id: roomId },
        data: { archivedAt: new Date() },
      });
    else if (isMaker)
      await tx.groupMember.update({
        where: { id: next.id },
        data: { role: "ADMIN" },
      });
  });
}

/** Stays out, with this link and with every later one. */
export async function takeOut(
  db: Db,
  me: Me,
  roomId: string,
  userId: string,
  now = new Date(),
) {
  await requireMember(db, me.id, roomId);
  await inRoom(db, roomId, async (tx) => {
    await requireHost(tx, me.id, roomId, now);
    const person = await tx.groupMember.findUnique({
      where: { groupId_userId: { groupId: roomId, userId } },
      select: { role: true },
    });
    // Whoever made the room is not taken out of it by a host for one evening.
    if (!person || userId === me.id || person.role === "ADMIN")
      throw notFound();
    await noteGone(tx, roomId, userId, me.id);
    await tx.room.update({
      where: { groupId: roomId },
      data: { outIds: { push: userId } },
    });
  });
}
