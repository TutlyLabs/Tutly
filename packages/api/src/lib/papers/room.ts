import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import type { LogEntry } from "@tutly/utils/papers";
import { GRACE_SECONDS, inRollOrder, questionCount } from "@tutly/utils/papers";

import type { TRPCContext } from "../../trpc";
import type { Test } from "./access";
import { enqueueAndForget } from "../../jobs/enqueue";
import { markTest } from "../../jobs/mark-test";
import { requireTestToWatch } from "./access";
import { closeOverdue } from "./mark";
import { findSitting } from "./sitting";

export type Stand =
  | "writing"
  | "handedIn"
  /** Signed in and somewhere else in the app. */
  | "online"
  | "notStarted";

/** One line of the live view. Only what a person looks at from afar. */
export interface RoomRow {
  id: string;
  username: string;
  /** Rows come in this order when all of them are sent. */
  rollNumber: string;
  name: string;
  image: string | null;
  stand: Stand;
  startedAt: Date | null;
  /** While writing: the end of the own time. */
  endsAt: Date | null;
  handedInAt: Date | null;
  /** After handing in early: the own end, which is kept when let back in. */
  ownEnd: Date | null;
  answered: number;
  questions: number;
  /** How often the window was left, and for how many seconds in all. */
  left: number;
  leftSeconds: number;
  pasted: number;
  /** Tried to paste where it is blocked. */
  blocked: number;
  offlineSeconds: number;
  /** Since when the window is left, right now. */
  awaySince: string | null;
  /** Since when nothing has been heard from the open page. */
  silentSince: Date | null;
  /** Wants to go on with another device. */
  waitsSince: string | null;
  extraMinutes: number;
}

export interface RoomCounts {
  writing: number;
  handedIn: number;
  online: number;
  notStarted: number;
  away: number;
  silent: number;
  waiting: number;
}

/** An open page is heard every 20 seconds, one in the background every minute. */
const SILENT_MS = 90_000;
/** `lastSeen` is written once a minute. */
const ONLINE_MS = 150_000;

interface RawRow {
  userId: string;
  username: string;
  name: string;
  image: string | null;
  mentors: (string | null)[];
  lastSeen: Date | null;
  id: string | null;
  isHandedIn: boolean;
  startedAt: Date | null;
  endsAt: Date | null;
  heardAt: Date | null;
  handedInAt: Date | null;
  isOwnHandIn: boolean | null;
  roll: string | null;
  answered: number | null;
  questions: number | null;
  left: number | null;
  leftSeconds: number | null;
  pasted: number | null;
  blocked: number | null;
  offlineSeconds: number | null;
  awaySince: string | null;
  waitsSince: string | null;
  extraMinutes: number | null;
}

const readRoom = (db: Db, test: Test) => db.$queryRaw<RawRow[]>`
  with people as (
    select username, array_agg("mentorUsername") as mentors
    from "EnrolledUsers" where "courseId" = ${test.courseId}
    group by username
  ), sat as (
    select distinct on (e.username) e.username, s.id, s.status, s."createdAt",
      s."editTime", s."updatedAt", s."submissionDate", s.sitting,
      s.data->'answers' as answers
    from submission s join "EnrolledUsers" e on e.id = s."enrolledUserId"
    where s."attachmentId" = ${test.id} and s.sitting is not null
    order by e.username, s."createdAt"
  )
  select u.id as "userId", u.username, u.name, u.image, p.mentors, u."lastSeen", sat.id,
    coalesce(sat.status = 'SUBMITTED', false) as "isHandedIn",
    sat."createdAt" as "startedAt", sat."editTime" as "endsAt",
    sat."updatedAt" as "heardAt", sat."submissionDate" as "handedInAt",
    sat.sitting->'log'->-1->>'kind' = 'handedIn' as "isOwnHandIn",
    (select count(*) from jsonb_each(sat.answers) a
      where jsonb_typeof(a.value) <> 'null')::int as answered,
    f."academicDetails"->>'rollNumber' as roll,
    jsonb_array_length(sat.sitting->'drawn') as questions,
    (sat.sitting->>'left')::int as "left",
    noticed."leftSeconds", noticed.pasted, noticed.blocked,
    noticed."offlineSeconds",
    sat.sitting->>'awaySince' as "awaySince",
    sat.sitting->>'waitsSince' as "waitsSince",
    (sat.sitting->>'extraMinutes')::int as "extraMinutes"
  from people p
  join "User" u on u.username = p.username and u.role = 'STUDENT'
  left join sat on sat.username = u.username
  left join "Profile" f on f."userId" = u.id
  left join lateral (
    select
      (sum(line.seconds) filter (where line.kind = 'returned'))::int
        as "leftSeconds",
      (sum(line.seconds) filter (where line.kind = 'offline'))::int
        as "offlineSeconds",
      (count(*) filter (where line.kind = 'paste'
        and line."isBlocked" is not true))::int as pasted,
      (count(*) filter (where line.kind = 'paste' and line."isBlocked"))::int
        as blocked
    from jsonb_to_recordset(sat.sitting->'log')
      as line(kind text, seconds int, "isBlocked" boolean)
  ) noticed on sat.id is not null
  order by u.username`;

function toRow(raw: RawRow, test: Test, now: Date): RoomRow {
  const isOver =
    raw.endsAt !== null &&
    now.getTime() > raw.endsAt.getTime() + GRACE_SECONDS * 1000;
  const isWriting = raw.id !== null && !raw.isHandedIn && !isOver;
  const isSilent =
    isWriting && now.getTime() - (raw.heardAt?.getTime() ?? 0) > SILENT_MS;
  const isOnline =
    raw.lastSeen !== null && now.getTime() - raw.lastSeen.getTime() < ONLINE_MS;
  const stand = isWriting
    ? "writing"
    : raw.id
      ? "handedIn"
      : isOnline
        ? "online"
        : "notStarted";
  return {
    id: raw.userId,
    username: raw.username,
    rollNumber: raw.roll?.trim() || raw.username,
    name: raw.name,
    image: raw.image,
    stand,
    startedAt: raw.startedAt,
    endsAt: isWriting ? raw.endsAt : null,
    handedInAt: stand === "handedIn" ? raw.handedInAt : null,
    ownEnd:
      stand === "handedIn" &&
      raw.isOwnHandIn &&
      raw.endsAt !== null &&
      raw.endsAt > now &&
      test.closesAt !== null &&
      test.closesAt > now
        ? raw.endsAt
        : null,
    answered: raw.answered ?? 0,
    questions: raw.questions ?? questionCount(test.paper),
    left: raw.left ?? 0,
    leftSeconds: raw.leftSeconds ?? 0,
    pasted: raw.pasted ?? 0,
    blocked: raw.blocked ?? 0,
    offlineSeconds: raw.offlineSeconds ?? 0,
    awaySince: isWriting ? raw.awaySince : null,
    silentSince: isSilent ? raw.heardAt : null,
    waitsSince: isWriting ? raw.waitsSince : null,
    extraMinutes:
      raw.extraMinutes ?? test.paper.needs[raw.username]?.extraMinutes ?? 0,
  };
}

/**
 * Everybody who looks at one test shares one reading of the database, and each
 * row knows when it last changed. So a page only gets what is new.
 */
interface Snapshot {
  id: string;
  version: number;
  readAt: number;
  rows: Map<string, { row: RoomRow; mentors: string[]; changedIn: number }>;
  reading: Promise<void> | null;
}

const FRESH_MS = 2_000;
const FORGET_MS = 10 * 60_000;
const snapshots = new Map<string, Snapshot>();

/** After an act of a teacher, whose page asks again at once. */
export function forgetRoom(testId: string) {
  const snapshot = snapshots.get(testId);
  if (snapshot) snapshot.readAt = 0;
}

async function refresh(db: Db, test: Test, snapshot: Snapshot) {
  const now = new Date();
  const closed = await closeOverdue(db, { testId: test.id, now });
  if (closed > 0) await enqueueAndForget(markTest, { testId: test.id });
  const { only } = test.paper;
  const isMeant = only && new Set(only);
  const raw = inRollOrder(
    (await readRoom(db, test)).filter(
      ({ username, id }) => !isMeant || isMeant.has(username) || id !== null,
    ),
    ({ roll, username }) => roll?.trim() || username,
  );
  const version = snapshot.version + 1;
  const rows: Snapshot["rows"] = new Map();
  for (const item of raw) {
    const row = toRow(item, test, now);
    const before = snapshot.rows.get(row.username);
    const isSame = before && JSON.stringify(before.row) === JSON.stringify(row);
    rows.set(row.username, {
      row,
      mentors: item.mentors.filter((name) => name !== null),
      changedIn: isSame ? before.changedIn : version,
    });
  }
  snapshot.rows = rows;
  snapshot.version = version;
  snapshot.readAt = now.getTime();
}

async function snapshotOf(db: Db, test: Test): Promise<Snapshot> {
  const now = Date.now();
  for (const [id, { readAt, reading }] of snapshots)
    if (!reading && now - readAt > FORGET_MS && id !== test.id)
      snapshots.delete(id);

  let snapshot = snapshots.get(test.id);
  if (!snapshot) {
    snapshot = {
      id: randomUUID(),
      version: 0,
      readAt: 0,
      rows: new Map(),
      reading: null,
    };
    snapshots.set(test.id, snapshot);
  }
  if (now - snapshot.readAt >= FRESH_MS) {
    const current = snapshot;
    current.reading ??= refresh(db, test, current).finally(() => {
      current.reading = null;
    });
    await current.reading;
  }
  return snapshot;
}

function countRows(rows: RoomRow[]): RoomCounts {
  const count = (fits: (row: RoomRow) => boolean) => rows.filter(fits).length;
  return {
    writing: count(({ stand }) => stand === "writing"),
    handedIn: count(({ stand }) => stand === "handedIn"),
    online: count(({ stand }) => stand === "online"),
    notStarted: count(({ stand }) => stand === "notStarted"),
    away: count(({ awaySince }) => awaySince !== null),
    silent: count(({ silentSince }) => silentSince !== null),
    waiting: count(({ waitsSince }) => waitsSince !== null),
  };
}

export interface Room {
  title: string;
  /** Sees and helps the own students only. */
  isMentor: boolean;
  /** Nobody can be let back in once the marks are out. */
  isReleased: boolean;
  /** Send it back to get only the rows that have changed since. */
  mark: string;
  /** All rows, or only the changed ones. */
  isComplete: boolean;
  now: Date;
  opensAt: Date | null;
  closesAt: Date | null;
  minutes: number | null;
  messages: { at: string; text: string }[];
  counts: RoomCounts;
  rows: RoomRow[];
}

/** The live view of a test, asked for again every few seconds. */
export async function lookIntoRoom(
  ctx: TRPCContext,
  { testId, since }: { testId: string; since?: string },
): Promise<Room> {
  const { test, mentor } = await requireTestToWatch(ctx, testId);
  const { id, version, rows } = await snapshotOf(ctx.db, test);
  const [sinceId, sinceVersion] = since?.split(":") ?? [];
  const known = sinceId === id ? Number(sinceVersion) : NaN;
  const isComplete = !(known <= version);

  const mine = [...rows.values()].filter(
    ({ mentors }) => !mentor || mentors.includes(mentor),
  );
  return {
    title: test.title,
    isMentor: mentor !== null,
    isReleased: Boolean(test.paper.marksShownAt),
    mark: `${id}:${version}`,
    isComplete,
    now: new Date(),
    opensAt: test.opensAt,
    closesAt: test.closesAt,
    minutes: test.minutes,
    messages: test.paper.messages,
    counts: countRows(mine.map(({ row }) => row)),
    rows: mine
      .filter(({ changedIn }) => isComplete || changedIn > known)
      .map(({ row }) => row),
  };
}

/** Everything that happened with one student. */
export async function studentRecord(
  ctx: TRPCContext,
  { testId, username }: { testId: string; username: string },
): Promise<{ startedAt: Date; endsAt: Date; record: LogEntry[] } | null> {
  const { test, mentor } = await requireTestToWatch(ctx, testId);
  const isMine = await ctx.db.enrolledUsers.count({
    where: {
      courseId: test.courseId,
      username,
      ...(mentor && { mentorUsername: mentor }),
    },
  });
  if (isMine === 0)
    throw new TRPCError({ code: "NOT_FOUND", message: "Student not found" });
  const sitting = await findSitting(ctx.db, testId, username);
  if (!sitting) return null;
  const { startedAt, endsAt } = sitting;
  return { startedAt, endsAt, record: sitting.sitting.log };
}
