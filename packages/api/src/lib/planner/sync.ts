import type { Db } from "@tutly/db";
import { dayKeyOf, daysBetween, isDayKey } from "@tutly/utils/engagement";

import type { SyncInput } from "../../schemas/planner";
import type { Transaction } from "../idempotency";
import type { Change, Clock, Merged } from "./merge";
import type { NewRow, Row, Table } from "./tables";
import { PLAN_LIMITS } from "../../schemas/planner";
import { withLock } from "../idempotency";
import { clockOf, mergeChange } from "./merge";
import { entryTable, sessionTable, todoTable, trackerTable } from "./tables";

/** Several changes of one row in a request become one. */
async function applyChanges<F extends object>(
  tx: Transaction,
  table: Table<F>,
  userId: string,
  changes: readonly Change<F>[],
  revision: number,
  clock: Clock,
): Promise<boolean> {
  if (changes.length === 0) return false;
  const ids = [...new Set(changes.map(({ id }) => id))];
  const rows = await table.read(tx, userId, ids);
  const stored = new Set(rows.map(({ id }) => id));
  const known = new Map<string, Merged<F>>(rows.map((row) => [row.id, row]));
  const changed = new Set<string>();
  for (const change of changes) {
    const before = known.get(change.id) ?? null;
    const merged = mergeChange(
      table.empty,
      before,
      change,
      clock,
      table.isExact,
    );
    if (!merged) continue;
    known.set(change.id, merged);
    changed.add(change.id);
  }

  const created: NewRow<F>[] = [];
  let isChanged = false;
  for (const id of changed) {
    const { fields, stamps } = known.get(id)!;
    const row = { userId, id, fields, stamps, revision };
    if (stored.has(id)) await table.update(tx, row);
    else if (table.isWhole(id, fields)) created.push(row);
    else continue;
    isChanged = true;
  }
  if (created.length > 0) await table.create(tx, created);
  return isChanged;
}

/** "<revision>.<day>". After a while deleted rows are gone for good. */
function readCursor(cursor: string | null, now: Date): number | null {
  const [revision = "", day = ""] = cursor?.split(".") ?? [];
  if (!/^\d{1,9}$/.test(revision) || !isDayKey(day)) return null;
  const age = daysBetween(day, dayKeyOf(now));
  return age < PLAN_LIMITS.deletedDays ? Number(revision) : null;
}

async function lastRevision(tx: Transaction, userId: string): Promise<number> {
  const [row] = await tx.$queryRaw<{ last: number }[]>`
    select greatest(
      (select max(revision) from "Todo" where "userId" = ${userId}),
      (select max(revision) from "Tracker" where "userId" = ${userId}),
      (select max(revision) from "TrackerEntry" where "userId" = ${userId}),
      (select max(revision) from "FocusSession" where "userId" = ${userId}),
      0
    )::int as last`;
  return row?.last ?? 0;
}

const forDevice = <F extends object>(rows: Row<F>[]) =>
  rows.map(({ id, createdAt, fields }) => ({ ...fields, id, createdAt }));

/** Takes the changes of one device and gives it those of the others. */
export function syncPlan(
  db: Db,
  userId: string,
  { cursor, sentAt, todos, trackers, entries, sessions }: SyncInput,
  now = new Date(),
) {
  return withLock(db, ["planner", userId], async (tx) => {
    const last = await lastRevision(tx, userId);
    const next = last + 1;
    const clock = clockOf(sentAt, now);
    const isChanged = [
      await applyChanges(tx, todoTable, userId, todos, next, clock),
      await applyChanges(tx, trackerTable, userId, trackers, next, clock),
      await applyChanges(tx, entryTable, userId, entries, next, clock),
      await applyChanges(tx, sessionTable, userId, sessions, next, clock),
    ].includes(true);
    const revision = isChanged ? next : last;

    const since = readCursor(cursor, now);
    // A cursor from before the account was emptied.
    const isAll = since === null || since > revision;
    const read = <F extends object>(table: Table<F>) =>
      isAll ? table.all(tx, userId, now) : table.newer(tx, userId, since);
    return {
      cursor: `${revision}.${dayKeyOf(now)}`,
      now,
      isAll,
      todos: forDevice(await read(todoTable)),
      trackers: forDevice(await read(trackerTable)),
      entries: forDevice(await read(entryTable)),
      sessions: forDevice(await read(sessionTable)),
    };
  });
}
