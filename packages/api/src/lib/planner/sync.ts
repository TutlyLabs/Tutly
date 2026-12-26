import { TRPCError } from "@trpc/server";

import type { Db, Todo as TodoRow } from "@tutly/db";
import { Prisma } from "@tutly/db/client";
import { dayKeyOf, daysBetween, isDayKey } from "@tutly/utils/engagement";

import type { Todo, TodoChange, TodoFields } from "../../schemas/planner";
import type { Transaction } from "../idempotency";
import { TODO_LIMITS, todoFieldNames } from "../../schemas/planner";
import { withLock } from "../idempotency";

const DAY_MS = 24 * 60 * 60_000;

type Stamps = Partial<Record<keyof TodoFields, number>>;
type Merged = { fields: TodoFields; stamps: Stamps };

const EMPTY: TodoFields = {
  parentId: null,
  title: "",
  note: "",
  day: null,
  time: null,
  due: null,
  minutes: null,
  repeat: null,
  order: 0,
  doneAt: null,
  deletedAt: null,
};

interface Clock {
  now: Date;
  /** Turns a time of the device into one of the server. */
  correct: (at?: Date | number) => Date;
}

/**
 * The clock of a device can be hours off. `sentAt` is its time now, so the
 * difference is known, and nothing can come from the future.
 */
export const clockOf = (sentAt: number, now: Date): Clock => ({
  now,
  correct: (at = sentAt) => {
    const time = Number(at) + now.getTime() - sentAt;
    return new Date(Math.max(0, Math.min(now.getTime(), time)));
  },
});

/**
 * Applies the fields that are newer than what is stored. The order of the calls
 * does not matter, and a change that arrives twice does nothing. Null when
 * nothing is new.
 */
export function mergeChange(
  stored: Merged | null,
  { set, at }: Pick<TodoChange, "set" | "at">,
  clock: Clock,
): Merged | null {
  const fields = { ...EMPTY, ...stored?.fields };
  const stamps = { ...stored?.stamps };
  let isChanged = false;
  for (const name of todoFieldNames) {
    let value = set[name];
    if (value === undefined) continue;
    if (value instanceof Date) {
      // Counted from the day the server heard of it, see `forgetDeleted`.
      value = name === "deletedAt" ? clock.now : clock.correct(value);
    }
    const stamp = clock.correct(at[name]).getTime();
    const known = stamps[name] ?? -1;
    const isNewer =
      stamp > known ||
      // The same moment on two devices: any rule, as long as it is one.
      (stamp === known && JSON.stringify(value) > JSON.stringify(fields[name]));
    if (!isNewer) continue;
    Object.assign(fields, { [name]: value });
    stamps[name] = stamp;
    isChanged = true;
  }
  return isChanged ? { fields, stamps } : null;
}

const fieldsOf = (row: TodoRow): TodoFields => ({
  parentId: row.parentId,
  title: row.title,
  note: row.note,
  day: row.day,
  time: row.time,
  due: row.due,
  minutes: row.minutes,
  repeat: row.repeat as TodoFields["repeat"],
  order: row.order,
  doneAt: row.doneAt,
  deletedAt: row.deletedAt,
});

const toTodo = (row: TodoRow): Todo => ({
  id: row.id,
  createdAt: row.createdAt,
  ...fieldsOf(row),
});

/** Several changes of one todo in a request become one. */
async function applyChanges(
  tx: Transaction,
  userId: string,
  changes: readonly TodoChange[],
  revision: number,
  clock: Clock,
): Promise<boolean> {
  if (changes.length === 0) return false;
  const rows = await tx.todo.findMany({
    where: { userId, id: { in: changes.map(({ id }) => id) } },
  });
  const known = new Map<string, Merged>(
    rows.map((row) => [
      row.id,
      { fields: fieldsOf(row), stamps: row.stamps as Stamps },
    ]),
  );
  const isStored = new Set(known.keys());
  const changed = new Set<string>();
  for (const change of changes) {
    const merged = mergeChange(known.get(change.id) ?? null, change, clock);
    if (!merged) continue;
    known.set(change.id, merged);
    changed.add(change.id);
  }

  const created: Prisma.TodoCreateManyInput[] = [];
  for (const id of changed) {
    const { fields, stamps } = known.get(id)!;
    const data = {
      ...fields,
      repeat: fields.repeat ?? Prisma.DbNull,
      stamps,
      revision,
    };
    if (isStored.has(id)) {
      await tx.todo.update({ where: { userId_id: { userId, id } }, data });
    } else {
      created.push({ ...data, userId, id });
    }
  }
  if (created.length > 0) {
    const open = await tx.todo.count({
      where: { userId, doneAt: null, deletedAt: null },
    });
    if (open + created.length > TODO_LIMITS.open) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: `You have ${open} open todos. Delete some to add new ones.`,
      });
    }
    await tx.todo.createMany({ data: created });
  }
  return changed.size > 0;
}

/** Everything a new device needs: open ones, and what was done lately. */
async function allOf(tx: Transaction, userId: string, now: Date) {
  const since = new Date(now.getTime() - TODO_LIMITS.doneDays * DAY_MS);
  const rows = await tx.todo.findMany({
    where: {
      userId,
      deletedAt: null,
      OR: [
        { doneAt: null },
        { doneAt: { gte: since } },
        { parentId: { not: null } },
      ],
    },
    orderBy: { revision: "asc" },
  });
  const ids = new Set(rows.map(({ id }) => id));
  return rows.filter(({ parentId }) => !parentId || ids.has(parentId));
}

/** "<revision>.<day>". After a while deleted todos are gone for good. */
function readCursor(cursor: string | null, now: Date): number | null {
  const [revision = "", day = ""] = cursor?.split(".") ?? [];
  if (!/^\d{1,9}$/.test(revision) || !isDayKey(day)) return null;
  const age = daysBetween(day, dayKeyOf(now));
  return age < TODO_LIMITS.deletedDays ? Number(revision) : null;
}

export interface SyncRequest {
  cursor: string | null;
  sentAt: number;
  changes: readonly TodoChange[];
}

/** Takes the changes of one device and gives it those of the others. */
export function syncTodos(
  db: Db,
  userId: string,
  { cursor, sentAt, changes }: SyncRequest,
  now = new Date(),
) {
  return withLock(db, ["planner", userId], async (tx) => {
    const { _max } = await tx.todo.aggregate({
      where: { userId },
      _max: { revision: true },
    });
    let revision = _max.revision ?? 0;
    const clock = clockOf(sentAt, now);
    if (await applyChanges(tx, userId, changes, revision + 1, clock)) {
      revision += 1;
    }

    const since = readCursor(cursor, now);
    // A cursor from before the account was emptied.
    const isAll = since === null || since > revision;
    const rows = isAll
      ? await allOf(tx, userId, now)
      : await tx.todo.findMany({
          where: { userId, revision: { gt: since } },
          orderBy: { revision: "asc" },
        });
    return {
      cursor: `${revision}.${dayKeyOf(now)}`,
      isAll,
      todos: rows.map(toTodo),
    };
  });
}

/**
 * Forgets deleted todos once every device has heard of it. The latest row of a
 * student stays, because the next revision counts on from it.
 */
export function forgetDeleted(db: Db, now: Date): Promise<number> {
  const before = new Date(now.getTime() - TODO_LIMITS.deletedDays * DAY_MS);
  return db.$executeRaw`
    delete from "Todo" t
    where t."deletedAt" < ${before} and t.revision < (
      select max(l.revision) from "Todo" l where l."userId" = t."userId"
    )`;
}
