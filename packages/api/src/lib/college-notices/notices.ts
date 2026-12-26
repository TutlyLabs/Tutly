import { z } from "zod";

import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";
import { keepsRight } from "@tutly/auth/modules";
import { Prisma } from "@tutly/db/client";

import {
  hasRead,
  isForReader,
  isInUse,
  noticesGroupId,
  READER_ROLES,
} from "./readers";

/** The client shows "99+" from here on, so counting further is wasted. */
const MAX_UNREAD = 100;

/** What a notice has besides its text. It is kept with the message. */
const storedSchema = z.object({
  title: z.string().catch(""),
  roles: z.array(z.enum(READER_ROLES)).catch([]),
  courseIds: z.array(z.string()).catch([]),
  onPhone: z.boolean().catch(false),
  file: z.object({ name: z.string(), url: z.string() }).nullable().catch(null),
  changedAt: z.string().nullable().catch(null),
});
export type StoredNotice = z.infer<typeof storedSchema>;

export const readStored = (metadata: unknown): StoredNotice =>
  storedSchema.parse(metadata ?? {});

type Me = Pick<SessionUser, "id" | "role" | "organizationId" | "organization">;

/** Who writes for the college reads all of its notices. */
export const canWriteNotices = (me: Me) =>
  me.organizationId !== null &&
  ["INSTRUCTOR", "ADMIN", "SUPER_ADMIN"].includes(me.role) &&
  keepsRight(me, "instructors_write_notices");

/** The writer, and whoever runs the college. */
export const canChangeNotice = (
  { id, role }: Pick<Me, "id" | "role">,
  writerId: string,
) => id === writerId || role === "ADMIN" || role === "SUPER_ADMIN";

/** The notices `m` this person may see. `u` is this person. */
const visibleTo = (me: Me, organizationId: string) => Prisma.sql`
  m."groupId" = ${noticesGroupId(organizationId)} and m."deletedAt" is null
    and ${canWriteNotices(me) ? Prisma.sql`true` : isForReader}`;

/** The row in the list of chats, or null when there is nothing to show. */
export async function noticesInList(db: Db, me: Me) {
  const { organizationId } = me;
  if (!organizationId) return null;
  const canWrite = canWriteNotices(me);
  const [[last], unread] = await Promise.all([
    db.$queryRaw<{ at: Date; title: string | null }[]>`
      select m."createdAt" as at, m.metadata->>'title' as title
      from "Message" m join "User" u on u.id = ${me.id}
      where ${visibleTo(me, organizationId)}
      order by m."createdAt" desc, m.id desc limit 1`,
    countUnreadNotices(db, me),
  ]);
  if (!last && !canWrite) return null;
  return {
    canWrite,
    unread,
    last: last ? { at: last.at, title: last.title ?? "" } : null,
  };
}

/** Notices for this person since the last look, never those from before. */
export async function countUnreadNotices(db: Db, me: Me): Promise<number> {
  if (!me.organizationId) return 0;
  const [row] = await db.$queryRaw<{ count: number }[]>`
    select count(*)::int as count from (
      select 1 from "Message" m
      join "User" u on u.id = ${me.id}
      left join "GroupMember" mine
        on mine."groupId" = m."groupId" and mine."userId" = u.id
      where m."groupId" = ${noticesGroupId(me.organizationId)}
        and m."deletedAt" is null and m."senderId" <> u.id
        and m."createdAt" > coalesce(mine."lastReadAt", u."createdAt")
        and ${isForReader}
      limit ${MAX_UNREAD}
    ) new`;
  return row?.count ?? 0;
}

interface NoticeRow {
  id: string;
  text: string;
  metadata: unknown;
  createdAt: Date;
  writerId: string;
  writerName: string;
  writerRole: string;
  readBy: number | null;
}

export interface NoticePage {
  query: string;
  limit: number;
  /** The last one of the page before. */
  cursor: { at: Date; id: string } | null;
}

export async function readNotices(
  db: Db,
  me: Me,
  { query, limit, cursor }: NoticePage,
) {
  const { organizationId } = me;
  if (!organizationId) return { items: [], nextCursor: null };
  const like = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const readBy = Prisma.sql`(
    select count(*)::int from "GroupMember" g join "User" u on u.id = g."userId"
    where g."groupId" = m."groupId" and g."lastReadAt" >= m."createdAt"
      and u.id <> m."senderId" and ${isInUse} and ${isForReader}
  )`;
  const rows = await db.$queryRaw<NoticeRow[]>`
    select m.id, m.content as text, m.metadata, m."createdAt",
      w.id as "writerId", w.name as "writerName", w.role::text as "writerRole",
      ${canWriteNotices(me) ? readBy : Prisma.sql`null::int`} as "readBy"
    from "Message" m
    join "User" u on u.id = ${me.id}
    join "User" w on w.id = m."senderId"
    where ${visibleTo(me, organizationId)}
      ${
        query
          ? Prisma.sql`and (m.content ilike ${like} or m.metadata->>'title' ilike ${like})`
          : Prisma.empty
      }
      ${
        cursor
          ? Prisma.sql`and (m."createdAt", m.id) < (${cursor.at}, ${cursor.id})`
          : Prisma.empty
      }
    order by m."createdAt" desc, m.id desc
    limit ${limit + 1}`;
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    items: page.map(
      ({ metadata, writerId, writerName, writerRole, ...row }) => {
        const { title, file, changedAt } = readStored(metadata);
        return {
          ...row,
          title,
          file,
          isChanged: changedAt !== null,
          /** Null when it comes from the office. */
          writer: writerRole === "INSTRUCTOR" ? writerName : null,
          canChange: canWriteNotices(me) && canChangeNotice(me, writerId),
        };
      },
    ),
    nextCursor:
      rows.length > limit && last ? { at: last.createdAt, id: last.id } : null,
  };
}

/** Who a notice is for and has not opened it, by name. */
export async function readNotYet(
  db: Db,
  organizationId: string,
  noticeId: string,
  { limit, cursor }: { limit: number; cursor: string | null },
) {
  const isFor = Prisma.sql`
    from "Message" m
    join "User" u on u."organizationId" = ${organizationId}
      and u.id <> m."senderId"
    where m.id = ${noticeId} and ${isInUse} and ${isForReader}`;
  const [[counts], rows] = await Promise.all([
    db.$queryRaw<{ all: number; missing: number }[]>`
      select count(*)::int as "all",
        (count(*) filter (where not ${hasRead}))::int as missing ${isFor}`,
    db.$queryRaw<
      {
        id: string;
        name: string;
        username: string;
        image: string | null;
        role: string;
      }[]
    >`
      select u.id, u.name, u.username, u.image, u.role::text as role ${isFor}
        and not ${hasRead}
        ${
          cursor
            ? Prisma.sql`and (u.name, u.id) >
                (select name, id from "User" where id = ${cursor})`
            : Prisma.empty
        }
      order by u.name, u.id limit ${limit + 1}`,
  ]);
  return { all: counts?.all ?? 0, missing: counts?.missing ?? 0, rows };
}

export async function countPeople(db: Db, organizationId: string) {
  const [row] = await db.$queryRaw<{ count: number }[]>`
    select count(*)::int as count from "User" u
    where u."organizationId" = ${organizationId} and ${isInUse}`;
  return row?.count ?? 0;
}

/** Whom a question goes to. The one who has been there longest. */
export async function officeOf(db: Db, organizationId: string) {
  const [office] = await db.$queryRaw<{ id: string }[]>`
    select u.id from "User" u
    where u."organizationId" = ${organizationId} and u.role = 'ADMIN'
      and ${isInUse}
    order by u."createdAt", u.id limit 1`;
  return office ?? null;
}
