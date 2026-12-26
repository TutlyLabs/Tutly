import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import { isInUse } from "./college-notices/readers";
import { idempotentId } from "./idempotency";
import { toMessage } from "./notifications/message";

type Me = Pick<SessionUser, "id" | "role" | "organizationId">;

/** How long the words of a message stay after the college deleted it. */
export const KEPT_DAYS = 90;

/** The admins `u` of a college who may judge a message of this writer. */
const collegeAdmins = (organizationId: Prisma.Sql, writerId: Prisma.Sql) =>
  Prisma.sql`
    u.role = 'ADMIN' and u."organizationId" = ${organizationId}
      and u.id <> ${writerId} and ${isInUse}`;

/** Who judges a report. Without an admin of the college, who runs Tutly. */
export async function judgesOf(
  db: Db,
  organizationId: string | null,
  writerId: string,
): Promise<{ people: { id: string; name: string }[]; isCollege: boolean }> {
  const admins = await db.$queryRaw<{ id: string; name: string }[]>`
    select u.id, u.name from "User" u
    where ${collegeAdmins(Prisma.sql`${organizationId}`, Prisma.sql`${writerId}`)}
    order by u."createdAt", u.id`;
  if (admins.length > 0) return { people: admins, isCollege: true };
  const others = await db.$queryRaw<{ id: string; name: string }[]>`
    select u.id, u.name from "User" u
    where u.role = 'SUPER_ADMIN' and u.id <> ${writerId} and ${isInUse}
    order by u."createdAt", u.id`;
  return { people: others, isCollege: false };
}

export const REPORT_EVENT = "CUSTOM_MESSAGE" as const;
export const REPORTED_HREF = "/community/reported";

/** Stores a report once for each reporter, and tells who judges it. */
export async function fileReport(
  db: Db,
  { id: reporterId, organizationId }: Pick<Me, "id" | "organizationId">,
  message: { id: string; senderId: string },
  reason: string,
): Promise<{ isNew: boolean }> {
  const messageId = message.id;
  const { count } = await db.messageReport.createMany({
    data: { messageId, organizationId, reporterId, reason: reason || null },
    skipDuplicates: true,
  });
  if (count === 0) return { isNew: false };

  const [{ people }, decided] = await Promise.all([
    judgesOf(db, organizationId, message.senderId),
    db.messageReport.count({ where: { messageId, decidedAt: { not: null } } }),
  ]);
  await db.notification.createMany({
    data: people
      .filter(({ id }) => id !== reporterId)
      .map(({ id }) => ({
        // More reports of the same message are one notification.
        id: idempotentId(id, "message-report", `${messageId}:${decided}`),
        intendedForId: id,
        eventType: REPORT_EVENT,
        mediumSent: "NOTIFICATION" as const,
        message: toMessage(
          "Somebody reported a message",
          "Have a look and decide what happens with it.",
        ),
        customLink: REPORTED_HREF,
        causedObjects: { reportedMessageId: messageId },
      })),
    skipDuplicates: true,
  });
  return { isNew: true };
}

/** The reports `r` about messages `m` that this person judges. */
function judgedBy({ id, role, organizationId }: Me): Prisma.Sql {
  if (role === "ADMIN" && organizationId) {
    return Prisma.sql`(
      r."organizationId" = ${organizationId} and m."senderId" <> ${id}
    )`;
  }
  if (role === "SUPER_ADMIN") {
    return Prisma.sql`(
      m."senderId" <> ${id} and not exists (
        select 1 from "User" u
        where ${collegeAdmins(Prisma.sql`r."organizationId"`, Prisma.sql`m."senderId"`)}
      )
    )`;
  }
  return Prisma.sql`false`;
}

export async function countOpenReports(db: Db, me: Me): Promise<number> {
  if (me.role !== "ADMIN" && me.role !== "SUPER_ADMIN") return 0;
  const [row] = await db.$queryRaw<{ count: number }[]>`
    select count(distinct r."messageId")::int as count
    from "MessageReport" r join "Message" m on m.id = r."messageId"
    where r."decidedAt" is null and ${judgedBy(me)}`;
  return row?.count ?? 0;
}

export async function mayJudge(db: Db, me: Me, messageId: string) {
  const [row] = await db.$queryRaw<{ id: string }[]>`
    select r.id from "MessageReport" r
    join "Message" m on m.id = r."messageId"
    where r."messageId" = ${messageId} and ${judgedBy(me)} limit 1`;
  return row !== undefined;
}

export interface ReportPage {
  isDone: boolean;
  limit: number;
  /** The last one of the page before. */
  cursor: { at: Date; id: string } | null;
}

/** Messages with a report, those of the same state together, latest first. */
async function reportedIds(
  db: Db,
  me: Me,
  { isDone, limit, cursor }: ReportPage,
) {
  const at = isDone
    ? Prisma.sql`max(r."decidedAt")`
    : Prisma.sql`max(r."createdAt")`;
  return db.$queryRaw<{ id: string; at: Date }[]>`
    select * from (
      select r."messageId" as id, ${at} as at
      from "MessageReport" r join "Message" m on m.id = r."messageId"
      where r."decidedAt" ${isDone ? Prisma.sql`is not null` : Prisma.sql`is null`}
        and ${judgedBy(me)}
      group by r."messageId"
    ) reported
    ${cursor ? Prisma.sql`where (at, id) < (${cursor.at}, ${cursor.id})` : Prisma.empty}
    order by at desc, id desc limit ${limit + 1}`;
}

const PERSON = { id: true, name: true, username: true, image: true } as const;
const WORDS = {
  id: true,
  type: true,
  content: true,
  metadata: true,
  createdAt: true,
  sender: { select: PERSON },
} as const;

interface Neighbour {
  /** The reported message it stands beside. */
  of: string;
  isBefore: boolean;
  id: string;
}

/** One message before and one after, but never from a chat of two people. */
const neighboursOf = (db: Db, ids: string[]) => db.$queryRaw<Neighbour[]>`
  select m.id as of, side."isBefore", near.id
  from "Message" m
  join "ChatGroup" g on g.id = m."groupId" and g.type <> 'DIRECT'
  cross join (values (true), (false)) side("isBefore")
  cross join lateral (
    select n.id from "Message" n
    where n."groupId" = m."groupId" and n."deletedAt" is null
      and n.type <> 'ACTIVITY'
      and case when side."isBefore"
        then (n."createdAt", n.id) < (m."createdAt", m.id)
        else (n."createdAt", n.id) > (m."createdAt", m.id) end
    order by
      case when side."isBefore" then n."createdAt" end desc,
      case when not side."isBefore" then n."createdAt" end asc
    limit 1
  ) near
  where m.id = any(${ids}::text[])`;

export async function readReports(db: Db, me: Me, page: ReportPage) {
  const found = await reportedIds(db, me, page);
  const shown = found.slice(0, page.limit);
  const ids = shown.map(({ id }) => id);
  const near = page.isDone ? [] : await neighboursOf(db, ids);
  const [messages, around] = await Promise.all([
    db.message.findMany({
      where: { id: { in: ids } },
      select: {
        ...WORDS,
        deletedAt: true,
        group: {
          select: {
            type: true,
            name: true,
            _count: { select: { members: true } },
            members: {
              where: { group: { type: "DIRECT" } },
              select: { user: { select: { name: true } } },
            },
          },
        },
        reports: {
          where: page.isDone
            ? { decidedAt: { not: null } }
            : { decidedAt: null },
          select: {
            reason: true,
            createdAt: true,
            decision: true,
            decidedAt: true,
            reporter: { select: PERSON },
            decidedBy: { select: { name: true } },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    }),
    db.message.findMany({
      where: { id: { in: near.map(({ id }) => id) } },
      select: WORDS,
    }),
  ]);
  const byId = new Map(messages.map((message) => [message.id, message]));
  const beside = (of: string, isBefore: boolean) => {
    const id = near.find((n) => n.of === of && n.isBefore === isBefore)?.id;
    return around.find((message) => message.id === id) ?? null;
  };

  const last = shown[shown.length - 1];
  return {
    items: shown.flatMap(({ id }) => {
      const message = byId.get(id);
      const [first] = message?.reports ?? [];
      if (!message || !first) return [];
      const { group, reports, deletedAt, ...words } = message;
      const decided = reports[reports.length - 1]!;
      return {
        id,
        message: words,
        before: beside(id, true),
        after: beside(id, false),
        where: {
          isDirect: group.type === "DIRECT",
          name: group.name,
          people: group._count.members,
          between: group.members.map(({ user }) => user.name),
        },
        reports: reports.map(({ reporter, reason, createdAt }) => ({
          ...{ reporter, reason, at: createdAt },
        })),
        /** The writer was faster than the college. */
        isGone: deletedAt !== null && decided.decision === null,
        decision: decided.decision,
        decidedAt: decided.decidedAt,
        decidedBy: decided.decidedBy?.name ?? null,
      };
    }),
    nextCursor:
      found.length > page.limit && last ? { at: last.at, id: last.id } : null,
  };
}

/** Kept with a message, so the writer reads who deleted it. */
export const deletedByCollege = (metadata: unknown): boolean =>
  typeof metadata === "object" &&
  metadata !== null &&
  "deletedByCollege" in metadata &&
  metadata.deletedByCollege === true;
