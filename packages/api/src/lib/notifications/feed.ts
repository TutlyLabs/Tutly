import type { Db } from "@tutly/db";
import type { NotificationEvent } from "@tutly/db/browser";
import { Prisma } from "@tutly/db/client";

import type { WorkStatus } from "../student-work";
import { classNumbers } from "../class-numbers";
import { readStored } from "../college-notices/notices";
import { hasRecording } from "../recording";
import { addMarks, POINT_FIELDS, workStatus } from "../student-work";

const PERSON = { id: true, name: true, username: true, image: true } as const;
/** Of a long day only the latest are looked up by name. */
const MAX_THINGS = 50;

interface Course {
  id: string;
  title: string;
}

export interface NoticeClass {
  id: string;
  title: string;
  number: number | null;
  hasRecording: boolean;
}

export type NoticeContent =
  | {
      kind: "message" | "mention";
      groupId: string;
      group: string;
      isDirect: boolean;
      quote: string | null;
      canReply: boolean;
    }
  | { kind: "class" | "missed" | "recording"; classes: NoticeClass[] }
  | {
      kind: "assignment";
      work: {
        id: string;
        title: string;
        dueDate: Date | null;
        status: WorkStatus;
      }[];
    }
  | {
      kind: "marked";
      work: {
        id: string;
        title: string;
        score: number;
        maxScore: number | null;
        feedback: string | null;
      }[];
    }
  | { kind: "notice"; title: string; text: string }
  /** Something without details, or what it was about is gone. */
  | { kind: "text"; text: string; url: string | null };

export interface Notice {
  /** All notifications that make up this row, the latest first. */
  ids: string[];
  at: Date;
  unread: boolean;
  /** How many of the same kind happened that day. */
  count: number;
  person: {
    id: string;
    name: string;
    username: string;
    image: string | null;
  } | null;
  course: Course | null;
  content: NoticeContent;
}

interface Bundle {
  at: Date;
  eventType: NotificationEvent;
  ids: string[];
  unread: number;
  causedById: string | null;
  message: string | null;
  url: string | null;
  objects: unknown[];
}

/** One row for each day in India and thing: a chat, or a course and what it is. */
const bundled = (userId: string, unreadOnly: boolean) => Prisma.sql`
  select *, coalesce(
    case
      when "eventType" in ('DIRECT_MESSAGE', 'CHAT_MENTION')
        then "causedObjects"->>'groupId'
      when "eventType" in ('CLASS_CREATED', 'ASSIGNMENT_CREATED')
        then "causedObjects"->>'courseId'
      when "eventType" in ('ASSIGNMENT_REVIEWED', 'ATTENDANCE_MISSED')
        then concat_ws(' ', "causedObjects"->>'courseId',
          "causedObjects"->>'about', "causedById")
    end, id) as thing,
    date_trunc('day', "createdAt" + interval '330 minutes') as day
  from "Notification"
  where "intendedForId" = ${userId}
    ${unreadOnly ? Prisma.sql`and "readAt" is null` : Prisma.empty}`;

const latest = (column: Prisma.Sql) =>
  Prisma.sql`(array_agg(${column} order by "createdAt" desc, id desc))[1]`;

export interface FeedInput {
  unreadOnly: boolean;
  limit: number;
  /** The last row of the page before. */
  before: { at: Date; id: string } | null;
}

export async function countUnread(db: Db, userId: string): Promise<number> {
  const [row] = await db.$queryRaw<{ count: number }[]>`
    select count(*)::int as count from (
      select 1 from (${bundled(userId, true)}) n group by day, "eventType", thing
    ) rows`;
  return row?.count ?? 0;
}

export async function readFeed(
  db: Db,
  user: { id: string; username: string },
  { unreadOnly, limit, before }: FeedInput,
): Promise<{ items: Notice[]; next: { at: Date; id: string } | null }> {
  const rows = await db.$queryRaw<Bundle[]>`
    select * from (
      select max("createdAt") as at, "eventType",
        array_agg(id order by "createdAt" desc, id desc) as ids,
        (count(*) filter (where "readAt" is null))::int as unread,
        ${latest(Prisma.sql`"causedById"`)} as "causedById",
        ${latest(Prisma.sql`message`)} as message,
        ${latest(Prisma.sql`"customLink"`)} as url,
        (array_agg("causedObjects" order by "createdAt" desc, id desc))[1:${Prisma.raw(String(MAX_THINGS))}]
          as objects
      from (${bundled(user.id, unreadOnly)}) n
      group by day, "eventType", thing
    ) feed
    ${before ? Prisma.sql`where (at, ids[1]) < (${before.at}, ${before.id})` : Prisma.empty}
    order by at desc, ids[1] desc
    limit ${limit + 1}`;
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    items: await describe(db, user, page),
    next:
      rows.length > limit && last ? { at: last.at, id: last.ids[0]! } : null,
  };
}

const text = (value: unknown) => (typeof value === "string" ? value : null);

/** What a notification is about. Older rows name one thing, newer ones a list. */
function aboutOf(objects: unknown[], legacyKey: "classId" | "assignmentId") {
  const ids = objects.flatMap((value) => {
    const { objectIds, [legacyKey]: one } = (value ?? {}) as Record<
      string,
      unknown
    >;
    return [...(Array.isArray(objectIds) ? objectIds : []), one].flatMap(
      (id) => text(id) ?? [],
    );
  });
  return [...new Set(ids)].slice(0, MAX_THINGS);
}

const keyOf = (objects: unknown[], key: string) =>
  text(((objects[0] ?? {}) as Record<string, unknown>)[key]);

const byId = <T extends { id: string }>(rows: T[]) =>
  new Map(rows.map((row) => [row.id, row]));

const pick = <T>(ids: string[], from: Map<string, T>) =>
  ids.flatMap((id) => from.get(id) ?? []);

const quoteOf = ({ type, content }: { type: string; content: string }) => {
  if (type === "IMAGE") return "A photo";
  if (type === "FILE") return "A file";
  return content.slice(0, 280);
};

/** Looks up what the rows are about, as far as this person may still see it. */
async function describe(
  db: Db,
  { id: userId, username }: { id: string; username: string },
  rows: Bundle[],
): Promise<Notice[]> {
  const is = (...events: NotificationEvent[]) =>
    rows.filter((row) => events.includes(row.eventType));
  const chats = is("DIRECT_MESSAGE", "CHAT_MENTION");
  const written = [...chats, ...is("COLLEGE_NOTICE")];
  const all = (
    events: Bundle[],
    of: (objects: unknown[]) => (string | null)[],
  ) => [
    ...new Set(
      events.flatMap((row) => of(row.objects).flatMap((v) => v ?? [])),
    ),
  ];
  const mine = { enrolledUsers: { some: { username } } };

  const [people, members, messages, classRows, workRows, markedRows] =
    await Promise.all([
      db.user.findMany({
        where: { id: { in: rows.flatMap((row) => row.causedById ?? []) } },
        select: PERSON,
      }),
      db.groupMember.findMany({
        where: {
          userId,
          groupId: { in: all(chats, (o) => [keyOf(o, "groupId")]) },
        },
        select: {
          groupId: true,
          role: true,
          group: {
            select: {
              name: true,
              type: true,
              postingPolicy: true,
              archivedAt: true,
            },
          },
        },
      }),
      db.message.findMany({
        where: {
          id: { in: all(written, (o) => [keyOf(o, "messageId")]) },
          deletedAt: null,
        },
        select: { id: true, type: true, content: true, metadata: true },
      }),
      db.class.findMany({
        where: {
          id: {
            in: all(is("CLASS_CREATED", "ATTENDANCE_MISSED"), (o) =>
              aboutOf(o, "classId"),
            ),
          },
          course: mine,
        },
        select: {
          id: true,
          title: true,
          courseId: true,
          classType: true,
          meetingUrl: true,
          course: { select: { id: true, title: true } },
          video: {
            select: {
              videoType: true,
              videoLink: true,
              hlsPlaylistUrl: true,
              status: true,
            },
          },
        },
      }),
      db.attachment.findMany({
        where: {
          id: {
            in: all(is("ASSIGNMENT_CREATED"), (o) =>
              aboutOf(o, "assignmentId"),
            ),
          },
          OR: [{ course: mine }, { courseId: null, class: { course: mine } }],
        },
        select: {
          id: true,
          title: true,
          dueDate: true,
          course: { select: { id: true, title: true } },
          class: { select: { course: { select: { id: true, title: true } } } },
          submissions: {
            where: { enrolledUser: { username } },
            select: { status: true, points: { select: POINT_FIELDS } },
          },
        },
      }),
      db.submission.findMany({
        where: {
          id: {
            in: all(is("ASSIGNMENT_REVIEWED"), (o) =>
              aboutOf(o, "assignmentId"),
            ),
          },
          enrolledUser: { username },
        },
        select: {
          id: true,
          enrolledUser: {
            select: { course: { select: { id: true, title: true } } },
          },
          assignment: { select: { id: true, title: true } },
          points: { select: POINT_FIELDS, orderBy: { updatedAt: "desc" } },
        },
      }),
    ]);

  const dated = await db.class.findMany({
    where: { courseId: { in: classRows.flatMap((row) => row.courseId ?? []) } },
    select: {
      id: true,
      title: true,
      courseId: true,
      classType: true,
      startTime: true,
      createdAt: true,
    },
  });
  const heldAt = (cls: (typeof dated)[number]) =>
    (cls.classType === "LIVE" && cls.startTime) || cls.createdAt;
  const numbers = classNumbers(
    dated.sort((a, b) => heldAt(a).getTime() - heldAt(b).getTime()),
  );

  const personOf = byId(people);
  const memberOf = new Map(members.map((row) => [row.groupId, row]));
  const messageOf = byId(messages);
  const classOf = byId(classRows);
  const workOf = byId(workRows);
  const markedOf = byId(markedRows);

  function contentOf(row: Bundle): {
    course: Course | null;
    content: NoticeContent;
  } {
    const plain = {
      course: null,
      content: { kind: "text", text: row.message ?? "", url: row.url },
    } as const;
    switch (row.eventType) {
      case "DIRECT_MESSAGE":
      case "CHAT_MENTION": {
        const groupId = keyOf(row.objects, "groupId");
        const member = groupId ? memberOf.get(groupId) : undefined;
        if (!groupId || !member) return plain;
        const { group, role } = member;
        const message = messageOf.get(keyOf(row.objects, "messageId") ?? "");
        return {
          course: null,
          content: {
            kind: row.eventType === "CHAT_MENTION" ? "mention" : "message",
            groupId,
            group: group.name,
            isDirect: group.type === "DIRECT",
            quote: message ? quoteOf(message) : null,
            canReply:
              group.archivedAt === null &&
              (group.postingPolicy === "EVERYONE" || role === "ADMIN"),
          },
        };
      }
      case "COLLEGE_NOTICE": {
        const notice = messageOf.get(keyOf(row.objects, "messageId") ?? "");
        if (!notice) return plain;
        const { title } = readStored(notice.metadata);
        const content = {
          kind: "notice",
          title,
          text: quoteOf(notice),
        } as const;
        return { course: null, content };
      }
      case "CLASS_CREATED":
      case "ATTENDANCE_MISSED": {
        const classes = pick(aboutOf(row.objects, "classId"), classOf);
        if (classes.length === 0) return plain;
        const isRecording = keyOf(row.objects, "about") === "recording";
        return {
          course: classes[0]!.course,
          content: {
            kind:
              row.eventType === "CLASS_CREATED"
                ? "class"
                : isRecording
                  ? "recording"
                  : "missed",
            classes: classes.map(({ id, title, video, ...cls }) => ({
              id,
              title,
              number: numbers.get(id) ?? null,
              hasRecording: hasRecording(cls, video),
            })),
          },
        };
      }
      case "ASSIGNMENT_CREATED": {
        const work = pick(aboutOf(row.objects, "assignmentId"), workOf);
        if (work.length === 0) return plain;
        return {
          course: work[0]!.course ?? work[0]!.class?.course ?? null,
          content: {
            kind: "assignment",
            work: work.map(({ id, title, dueDate, submissions }) => ({
              id,
              title,
              dueDate,
              status: workStatus(submissions),
            })),
          },
        };
      }
      case "ASSIGNMENT_REVIEWED": {
        const work = pick(aboutOf(row.objects, "assignmentId"), markedOf);
        if (work.length === 0) return plain;
        return {
          course: work[0]!.enrolledUser.course,
          content: {
            kind: "marked",
            work: work.map(({ assignment, points }) => ({
              id: assignment.id,
              title: assignment.title,
              ...addMarks(points),
              feedback:
                points.find((point) => point.feedback?.trim())?.feedback ??
                null,
            })),
          },
        };
      }
      default:
        return plain;
    }
  }

  return rows.map((row) => {
    const { course, content } = contentOf(row);
    const things =
      "classes" in content
        ? content.classes.length
        : "work" in content
          ? content.work.length
          : 0;
    return {
      ids: row.ids,
      at: row.at,
      unread: row.unread > 0,
      count: things || row.ids.length,
      person: personOf.get(row.causedById ?? "") ?? null,
      course,
      content,
    };
  });
}
