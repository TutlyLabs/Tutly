import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type { PastRoom } from "../../schemas/room";
import type { Transaction } from "../idempotency";

/** So long a person can still report who they met in a room. */
const REPORT_MS = 30 * 24 * 60 * 60_000;

/**
 * Takes a person out of the room and keeps when they were in it. Without that,
 * nobody could report somebody who took them out, or who left first.
 */
export async function noteGone(
  tx: Transaction,
  roomId: string,
  userId: string,
  byId: string,
) {
  const member = await tx.groupMember.delete({
    where: { groupId_userId: { groupId: roomId, userId } },
    select: { joinedAt: true },
  });
  await tx.room.update({
    where: { groupId: roomId },
    data: { goneIds: { push: userId } },
  });
  await tx.message.create({
    data: {
      groupId: roomId,
      senderId: byId,
      type: "ACTIVITY",
      content: "",
      metadata: {
        goneId: userId,
        joinedAt: member.joinedAt.toISOString(),
        isOut: byId !== userId,
      },
    },
  });
}

/** Everybody's time in these rooms, until now or until they went. */
const stays = (roomIds: string[], since: Date) => Prisma.sql`
  select m."groupId" as "roomId", m."userId", m."joinedAt" as "from",
    'infinity'::timestamp as until, false as "isOut"
  from "GroupMember" m join "ChatGroup" g on g.id = m."groupId"
  where g.id = any(${roomIds}::text[]) and g.type = 'ROOM'
  union all
  select n."groupId", n.metadata->>'goneId',
    (n.metadata->>'joinedAt')::timestamptz at time zone 'UTC',
    n."createdAt", (n.metadata->>'isOut')::boolean
  from "Message" n join "ChatGroup" g on g.id = n."groupId"
  where g.id = any(${roomIds}::text[]) and g.type = 'ROOM'
    and n.type = 'ACTIVITY' and n.metadata->>'goneId' is not null
    and n."createdAt" > ${since}`;

export interface Met {
  id: string;
  name: string;
  image: string | null;
  /** The last moment both were in the room; `null` while both still are. */
  until: Date | null;
}

/**
 * Whom somebody was in a room with, as long as it can be reported. Empty for a
 * stranger, so to them the room does not exist.
 */
export function metIn(
  db: Db,
  userId: string,
  roomId: string,
  now = new Date(),
): Promise<Met[]> {
  const since = new Date(now.getTime() - REPORT_MS);
  return db.$queryRaw<Met[]>`
    with stay as (${stays([roomId], since)})
    select u.id, u.name, u.image,
      nullif(max(least(mine.until, theirs.until)), 'infinity') as until
    from stay mine
    join stay theirs on theirs."userId" <> mine."userId"
      and theirs."from" <= mine.until and mine."from" <= theirs.until
    join "User" u on u.id = theirs."userId"
    where mine."userId" = ${userId}
    group by u.id order by u.name, u.id`;
}

/** Rooms somebody is no longer in, where they can still report a person. */
export async function pastRooms(
  db: Db,
  userId: string,
  now = new Date(),
): Promise<PastRoom[]> {
  const since = new Date(now.getTime() - REPORT_MS);
  const rooms = await db.room.findMany({
    where: { goneIds: { has: userId } },
    select: { groupId: true },
  });
  if (rooms.length === 0) return [];
  const roomIds = rooms.map(({ groupId }) => groupId);
  return db.$queryRaw<PastRoom[]>`
    with stay as (${stays(roomIds, since)})
    select g.id, g.name, last.until as "goneAt", last."isOut"
    from (
      select distinct on (s."roomId") s."roomId", s.until, s."isOut"
      from stay s where s."userId" = ${userId}
      order by s."roomId", s.until desc
    ) last
    join "ChatGroup" g on g.id = last."roomId"
    where last.until < 'infinity' and exists (
      select 1 from stay mine
      join stay theirs on theirs."roomId" = mine."roomId"
        and theirs."userId" <> mine."userId"
        and theirs."from" <= mine.until and mine."from" <= theirs.until
      where mine."userId" = ${userId} and mine."roomId" = g.id
    )
    order by last.until desc`;
}
