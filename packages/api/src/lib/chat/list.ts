import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";

/** The client shows "99+" from here on, so counting further is wasted. */
const MAX_UNREAD = 100;
const TEXT_SHOWN = 140;

export type ChatKind = "COURSE" | "MENTOR" | "DIRECT" | "CUSTOM";

interface ChatRow {
  id: string;
  kind: ChatKind;
  name: string;
  courseId: string | null;
  courseTitle: string | null;
  mentorUsername: string | null;
  isAdmin: boolean;
  canPost: boolean;
  lastReadAt: Date | null;
  people: number;
  unread: number;
  lastAt: Date | null;
  lastType: "TEXT" | "IMAGE" | "FILE" | "ACTIVITY" | null;
  lastText: string | null;
  lastById: string | null;
  lastByName: string | null;
}

export interface ChatPerson {
  id: string;
  username: string;
  name: string;
  image: string | null;
  role: string;
}

/** The chats of somebody, the latest first, with what a row needs. */
export async function chatsOf(db: Db, { id: userId }: Pick<SessionUser, "id">) {
  const rows = await db.$queryRaw<ChatRow[]>`
    select g.id, g.type::text as kind, g.name, g."mentorUsername",
      c.id as "courseId", c.title as "courseTitle",
      me.role = 'ADMIN' as "isAdmin",
      (g."postingPolicy" = 'EVERYONE' or me.role = 'ADMIN') as "canPost",
      me."lastReadAt",
      (select count(*)::int from "GroupMember" o where o."groupId" = g.id)
        as people,
      (select count(*)::int from (
        select 1 from "Message" m
        where m."groupId" = g.id and m."deletedAt" is null
          and m."senderId" <> ${userId}
          and (me."lastReadAt" is null or m."createdAt" > me."lastReadAt")
        limit ${MAX_UNREAD}
      ) new) as unread,
      last."createdAt" as "lastAt", last.type::text as "lastType",
      left(last.content, ${TEXT_SHOWN}) as "lastText",
      last."senderId" as "lastById", last.name as "lastByName"
    from "GroupMember" me
    join "ChatGroup" g on g.id = me."groupId" and g."archivedAt" is null
      and g.type not in ('COLLEGE', 'ROOM')
    left join "Course" c on c.id = g."courseId"
    left join lateral (
      select m."createdAt", m.type, m.content, m."senderId", u.name
      from "Message" m join "User" u on u.id = m."senderId"
      where m."groupId" = g.id and m."deletedAt" is null
      order by m."createdAt" desc, m.id desc limit 1
    ) last on true
    where me."userId" = ${userId}
    order by coalesce(last."createdAt", g."createdAt") desc, g.id`;

  const faces = await facesOf(db, userId, rows);
  return rows.map(({ courseId, courseTitle, mentorUsername, ...row }) => {
    const { lastAt, lastType, lastText, lastById, lastByName, ...chat } = row;
    const people = faces.get(chat.id) ?? [];
    return {
      ...chat,
      course:
        courseId && courseTitle ? { id: courseId, title: courseTitle } : null,
      /** The other one in a chat of two, and the mentor of a mentor's group. */
      person:
        chat.kind === "DIRECT"
          ? (people[0] ?? null)
          : (people.find(({ username }) => username === mentorUsername) ??
            null),
      /** Two of the people, for the picture of a group. */
      faces: people.map(({ id, image }) => ({ id, image })),
      last:
        lastAt && lastType && lastById && lastByName !== null
          ? {
              at: lastAt,
              type: lastType,
              text: lastText ?? "",
              by: { id: lastById, name: lastByName },
            }
          : null,
    };
  });
}

/** Two people of each group, its mentor first, and never oneself in a pair. */
async function facesOf(db: Db, userId: string, chats: ChatRow[]) {
  const ids = chats
    .filter(({ kind }) => kind !== "COURSE")
    .map((chat) => chat.id);
  const rows =
    ids.length === 0
      ? []
      : await db.$queryRaw<(ChatPerson & { groupId: string })[]>`
          select g.id as "groupId", u.id, u.username, u.name, u.image,
            u.role::text as role
          from "ChatGroup" g
          cross join lateral (
            select u.*, m."joinedAt"
            from "GroupMember" m join "User" u on u.id = m."userId"
            where m."groupId" = g.id
              and not (g.type = 'DIRECT' and u.id = ${userId})
            order by u.username = g."mentorUsername" desc nulls last,
              m."joinedAt", m.id
            limit 2
          ) u
          where g.id = any(${ids}::text[])`;
  const faces = new Map<string, ChatPerson[]>();
  for (const { groupId, ...person } of rows) {
    faces.set(groupId, [...(faces.get(groupId) ?? []), person]);
  }
  return faces;
}

/** The mentors of a student who has not written to them yet. */
export async function mentorsToWrite(
  db: Db,
  { username }: Pick<SessionUser, "username">,
  written: ReadonlySet<string>,
) {
  const now = new Date();
  const running = [{ endDate: null }, { endDate: { gte: now } }];
  const rows = await db.enrolledUsers.findMany({
    where: {
      username,
      OR: running,
      course: { isPublished: true, OR: running },
      mentor: { isNot: null },
    },
    select: {
      mentor: {
        select: {
          id: true,
          username: true,
          name: true,
          image: true,
          role: true,
        },
      },
    },
    orderBy: { startDate: "desc" },
  });
  const mentors = new Map<string, ChatPerson>();
  for (const { mentor } of rows) {
    if (mentor && !written.has(mentor.id)) mentors.set(mentor.id, mentor);
  }
  return [...mentors.values()];
}
