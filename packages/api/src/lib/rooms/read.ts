import type { Db } from "@tutly/db";
import type { RoomSound } from "@tutly/utils/rooms";
import { startOfDay, weekKeyOf } from "@tutly/utils/engagement";

import type { RoomPage, RoomRow } from "../../schemas/room";
import type { Me } from "./member";
import { closedFor, requireMember } from "./member";
import { hostOf, isHere, seatOf, sessionsIn } from "./people";

const NIGHT_MS = 12 * 60 * 60_000;
/** An evening that is over is no plan any more. */
const PAST_MS = 3 * 60 * 60_000;

const PERSON = { id: true, name: true, image: true } as const;
const MEMBER = {
  userId: true,
  role: true,
  coming: true,
  hereAt: true,
  hereSince: true,
  joinedAt: true,
  user: { select: PERSON },
} as const;
const IN_ORDER = [{ joinedAt: "asc" }, { id: "asc" }] as const;

export const isAhead = (startsAt: Date | null, now: Date) =>
  startsAt !== null && startsAt.getTime() > now.getTime() - PAST_MS;

/** One number for all of them. A session counts once it is over. */
async function together(db: Db, roomId: string, now: Date) {
  const week = startOfDay(weekKeyOf(now));
  const night = new Date(now.getTime() - NIGHT_MS);
  const [row] = await db.$queryRaw<{ minutes: number; done: number }[]>`
    with own as (
      select s."userId", s."startedAt", s."lengthSec",
        s."endsAt" + s."restSec" * interval '1 second' as until, s."endsAt"
      from "FocusSession" s
      join "GroupMember" m on m."groupId" = s."roomId" and m."userId" = s."userId"
      where s."roomId" = ${roomId} and s."deletedAt" is null
        and s."startedAt" >= ${week < night ? week : night}
    )
    select
      (select coalesce(sum(o."lengthSec" / 60), 0)::int from own o
        where o."startedAt" >= ${week} and o."endsAt" <= ${now}) as minutes,
      (select count(*)::int from "Todo" t
        where t."deletedAt" is null and exists (
          select 1 from own o where o."userId" = t."userId"
            and o."startedAt" >= ${night}
            and t."doneAt" between o."startedAt" and o.until
        ))
      + (select count(*)::int from "TrackerEntry" e
        where e."deletedAt" is null and e."itemId" is not null and exists (
          select 1 from own o where o."userId" = e."userId"
            and o."startedAt" >= ${night}
            and e."createdAt" between o."startedAt" and o.until
        )) as done`;
  return { minutes: row?.minutes ?? 0, done: row?.done ?? 0 };
}

export async function roomPage(
  db: Db,
  me: Me,
  roomId: string,
  now = new Date(),
): Promise<RoomPage> {
  const { name, room, isMaker } = await requireMember(db, me.id, roomId);
  const closed = await closedFor(db, me, now);
  if (closed) return { isClosed: true, name, ...closed };

  const members = await db.groupMember.findMany({
    where: { groupId: roomId },
    orderBy: [...IN_ORDER],
    select: MEMBER,
  });
  const [sessions, sums] = await Promise.all([
    sessionsIn(
      db,
      [roomId],
      members.map(({ userId }) => userId),
      now,
    ),
    together(db, roomId, now),
  ]);
  const { startsAt, startedAt, endsAt, restSec, sound, soundAt } = room;
  return {
    isClosed: false,
    id: roomId,
    name,
    purpose: room.purpose,
    startsAt: isAhead(startsAt, now) ? startsAt : null,
    now,
    hostId: hostOf(members, sessions, now),
    isMaker,
    timer: startedAt && endsAt ? { startedAt, endsAt, restSec } : null,
    sound: sound && soundAt ? { name: sound as RoomSound, at: soundAt } : null,
    link:
      room.linkEndsAt > now
        ? { key: room.shareKey, endsAt: room.linkEndsAt }
        : null,
    people: members.map((member) => ({
      ...member.user,
      ...seatOf(member, sessions, now),
      coming: member.coming,
    })),
    together: { minutes: sums.minutes, goalHours: room.goalHours },
    doneTonight: sums.done,
  };
}

/** Where somebody is first, then what is planned, then the rest. */
export async function roomsOf(
  db: Db,
  userId: string,
  now = new Date(),
): Promise<RoomRow[]> {
  const groups = await db.chatGroup.findMany({
    where: { type: "ROOM", archivedAt: null, members: { some: { userId } } },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      room: { select: { purpose: true, startsAt: true, endsAt: true } },
      members: { orderBy: [...IN_ORDER], select: MEMBER },
    },
  });
  const sessions = await sessionsIn(
    db,
    groups.map(({ id }) => id),
    [...new Set(groups.flatMap(({ members }) => members.map((m) => m.userId)))],
    now,
  );
  const rows = groups.map(({ id, name, room, members }): RoomRow => {
    const inRoom = sessions.filter(({ roomId }) => roomId === id);
    const startsAt = room?.startsAt ?? null;
    const endsAt = room?.endsAt ?? null;
    return {
      id,
      name,
      purpose: room?.purpose ?? "",
      startsAt: isAhead(startsAt, now) ? startsAt : null,
      endsAt: endsAt && endsAt > now ? endsAt : null,
      maker: members.find(({ role }) => role === "ADMIN")?.user.name ?? "",
      coming: members.find((member) => member.userId === userId)!.coming,
      people: members
        .filter((member) => member.userId !== userId)
        .map((member) => ({
          ...member.user,
          isHere: isHere(member, inRoom, now),
        })),
    };
  });
  const rank = ({ people, startsAt }: RoomRow) =>
    people.some((one) => one.isHere) ? 0 : startsAt ? 1 : 2;
  return rows.sort((a, b) => rank(a) - rank(b));
}
