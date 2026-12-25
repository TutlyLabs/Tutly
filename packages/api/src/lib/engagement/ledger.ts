import { randomUUID } from "node:crypto";

import type { Db, PointEventKind } from "@tutly/db";
import type { DayKey, WeekKey } from "@tutly/utils/engagement";
import { Prisma } from "@tutly/db/client";
import { addDays, endOfWeek } from "@tutly/utils/engagement";

export type Tx = Omit<
  Db,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends"
>;

/** Acts of the last seconds of Sunday are still handled after midnight. */
export const CLOSE_AFTER_MS = 15 * 60_000;

const BATCH = 200;

export function inBatches<T>(items: readonly T[]): T[][] {
  const batches: T[][] = [];
  for (let from = 0; from < items.length; from += BATCH)
    batches.push(items.slice(from, from + BATCH));
  return batches;
}

/**
 * Runs `work` while no one else changes what these students have earned. Read
 * the facts inside it: every statement then sees what the previous holder of
 * the lock has written.
 */
export function withStudents<T>(
  db: Db,
  userIds: readonly string[],
  work: (tx: Tx) => Promise<T>,
): Promise<T> {
  return db.$transaction(
    async (tx) => {
      await tx.$executeRaw`
        select pg_advisory_xact_lock(key) from (
          select distinct hashtextextended('engagement:' || id, 0) as key
          from unnest(${userIds}::text[]) as id order by key
        ) keys`;
      return work(tx);
    },
    { maxWait: 15_000, timeout: 30_000 },
  );
}

/** What a student should have for one item, worked out from the records. */
export interface Claim {
  userId: string;
  courseId: string | null;
  kind: PointEventKind;
  refId: string;
  points: number;
  /** While this stays the same, the stored value stays too. */
  basis: string | null;
  /** When the thing itself happened, however late it was recorded. */
  day: DayKey;
  /** Shown to the student when this claim lowers or removes an award. */
  correction: string;
}

export interface Held {
  revision: number;
  points: number;
  basis: string | null;
  /** The day of the last change. */
  day: DayKey;
}

export type ClaimKey = Pick<Claim, "userId" | "kind" | "refId">;

export const claimKey = ({ userId, kind, refId }: ClaimKey) =>
  `${userId} ${kind} ${refId}`;

export async function heldAwards(
  tx: Tx,
  keys: readonly ClaimKey[],
): Promise<Map<string, Held>> {
  if (keys.length === 0) return new Map();
  const unique = (values: string[]) => [...new Set(values)];
  const rows = await tx.$queryRaw<(ClaimKey & Held)[]>`
    select "userId", kind, "refId", max(revision)::int as revision,
      sum(points)::int as points,
      (array_agg(basis order by revision desc))[1] as basis,
      (array_agg(day order by revision desc))[1] as day
    from "PointEvent"
    where "userId" = any(${unique(keys.map((key) => key.userId))}::text[])
      and kind = any(${unique(keys.map((key) => key.kind))}::"PointEventKind"[])
      and "refId" = any(${unique(keys.map((key) => key.refId))}::text[])
    group by 1, 2, 3`;
  return new Map(rows.map((row) => [claimKey(row), row]));
}

/**
 * Adds what is missing between the claims and the ledger. Call it inside
 * `withStudents`. Points that are taken back go off the day that had them.
 * Returns the students whose points changed.
 */
export async function settle(
  tx: Tx,
  claims: readonly Claim[],
  now: Date,
): Promise<Set<string>> {
  const held = await heldAwards(tx, claims);
  const rows = claims.flatMap((claim) => {
    const current = held.get(claimKey(claim));
    if (current && current.basis === claim.basis) return [];
    const difference = claim.points - (current?.points ?? 0);
    if (difference === 0) return [];
    return [
      {
        id: randomUUID(),
        userId: claim.userId,
        courseId: claim.courseId,
        kind: claim.kind,
        refId: claim.refId,
        revision: current ? current.revision + 1 : 0,
        points: difference,
        basis: claim.basis,
        day: current && difference < 0 ? current.day : claim.day,
        reason: difference < 0 ? claim.correction : null,
        createdAt: now,
      },
    ];
  });
  if (rows.length > 0) await tx.pointEvent.createMany({ data: rows });
  return new Set(rows.map((row) => row.userId));
}

/** Days are plain text that sorts by date. */
export const isInWeek = (day: Prisma.Sql, week: WeekKey) =>
  Prisma.sql`${day} between ${week} and ${addDays(week, 6)}`;

/**
 * Counts for the result of a week: known before it was closed. Records that
 * arrive later, such as old attendance, change totals but no result.
 */
export const isInResult = (createdAt: Prisma.Sql, week: WeekKey) =>
  recordedBefore(
    createdAt,
    new Date(endOfWeek(week).getTime() + CLOSE_AFTER_MS),
  );

/** The column holds UTC without saying so. */
export const recordedBefore = (createdAt: Prisma.Sql, at: Date) =>
  Prisma.sql`${createdAt} < ${at.toISOString()}::timestamptz at time zone 'UTC'`;

/** Corrections can outweigh a quiet week, but nobody sees less than nothing. */
export async function pointsOf(
  db: Pick<Tx, "$queryRaw">,
  userId: string,
  week: WeekKey,
): Promise<{ thisWeek: number; lifetime: number }> {
  const [row] = await db.$queryRaw<{ thisWeek: number; lifetime: number }[]>`
    select
      greatest(0, coalesce(
        sum(points) filter (where ${isInWeek(Prisma.sql`day`, week)}), 0
      ))::int as "thisWeek",
      greatest(0, coalesce(sum(points), 0))::int as lifetime
    from "PointEvent" where "userId" = ${userId}`;
  return row ?? { thisWeek: 0, lifetime: 0 };
}

export async function bestWeekOf(
  db: Pick<Tx, "$queryRaw">,
  userId: string,
): Promise<{ weekKey: WeekKey; points: number } | null> {
  const [row] = await db.$queryRaw<{ weekKey: WeekKey; points: number }[]>`
    select to_char(date_trunc('week', day::date), 'YYYY-MM-DD') as "weekKey",
      sum(points)::int as points
    from "PointEvent" where "userId" = ${userId}
    group by 1 having sum(points) > 0
    order by points desc, "weekKey" desc limit 1`;
  return row ?? null;
}
