import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";
import { addDays, dayKeyOf } from "@tutly/utils/engagement";

import type {
  FocusFields,
  TodoFields,
  TrackerEntryFields,
  TrackerFields,
} from "../../schemas/planner";
import type { Transaction } from "../idempotency";
import type { Merged, Stamps } from "./merge";
import { PLAN_LIMITS } from "../../schemas/planner";

const DAY_MS = 24 * 60 * 60_000;
/** Of trackers without a list. A new device does not need older days. */
const ENTRY_DAYS = 400;

export interface Row<F> extends Merged<F> {
  id: string;
  createdAt: Date;
}

export interface NewRow<F> extends Merged<F> {
  userId: string;
  id: string;
  revision: number;
}

/** What the sync needs to know about one kind of row. */
export interface Table<F extends object> {
  empty: F;
  /** Its times are those of the server already, see `offset` on the device. */
  isExact?: true;
  /** A late edit of something that is long gone does not bring it back. */
  isWhole: (id: string, fields: F) => boolean;
  read: (tx: Transaction, userId: string, ids: string[]) => Promise<Row<F>[]>;
  newer: (
    tx: Transaction,
    userId: string,
    revision: number,
  ) => Promise<Row<F>[]>;
  /** What a new device needs. */
  all: (tx: Transaction, userId: string, now: Date) => Promise<Row<F>[]>;
  create: (tx: Transaction, rows: NewRow<F>[]) => Promise<void>;
  update: (tx: Transaction, row: NewRow<F>) => Promise<void>;
}

/** Throws when there would be too many. */
function limit(count: number, most: number, what: string) {
  if (count <= most) return;
  throw new TRPCError({
    code: "PRECONDITION_FAILED",
    message: `You have ${most} ${what}. Delete some to add new ones.`,
  });
}

/** The database knows JSON columns only as JSON; `empty` has their types. */
const rowsAs =
  <F extends object>(empty: F) =>
  (
    rows: { id: string; createdAt: Date; stamps: Prisma.JsonValue }[],
  ): Row<F>[] =>
    rows.map((row) => ({
      id: row.id,
      createdAt: row.createdAt,
      stamps: row.stamps as Stamps<F>,
      fields: Object.fromEntries(
        Object.entries(row).filter(([name]) => name in empty),
      ) as F,
    }));

const oldestFirst = { revision: "asc" } as const;

const NO_TODO: TodoFields = {
  parentId: null,
  title: "",
  note: "",
  day: null,
  time: null,
  due: null,
  minutes: null,
  repeat: null,
  order: 0,
  trackerId: null,
  doneAt: null,
  deletedAt: null,
};
const asTodos = rowsAs(NO_TODO);
const todoData = ({ fields, ...row }: NewRow<TodoFields>) => ({
  ...row,
  ...fields,
  repeat: fields.repeat ?? Prisma.DbNull,
});

export const todoTable: Table<TodoFields> = {
  empty: NO_TODO,
  isWhole: (id, { title }) => title !== "" || /^(?:class|assignment):/.test(id),
  read: async (tx, userId, ids) =>
    asTodos(await tx.todo.findMany({ where: { userId, id: { in: ids } } })),
  newer: async (tx, userId, revision) =>
    asTodos(
      await tx.todo.findMany({
        where: { userId, revision: { gt: revision } },
        orderBy: oldestFirst,
      }),
    ),
  /** Open ones, what was done lately, and the steps of both. */
  async all(tx, userId, now) {
    const since = new Date(now.getTime() - PLAN_LIMITS.doneDays * DAY_MS);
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
      orderBy: oldestFirst,
    });
    const ids = new Set(rows.map(({ id }) => id));
    return asTodos(
      rows.filter(({ parentId }) => !parentId || ids.has(parentId)),
    );
  },
  async create(tx, rows) {
    const open = await tx.todo.count({
      where: { userId: rows[0]?.userId, doneAt: null, deletedAt: null },
    });
    limit(open + rows.length, PLAN_LIMITS.openTodos, "open todos");
    await tx.todo.createMany({ data: rows.map(todoData) });
  },
  async update(tx, row) {
    const { userId, id } = row;
    await tx.todo.update({
      where: { userId_id: { userId, id } },
      data: todoData(row),
    });
  },
};

const NO_TRACKER: TrackerFields = {
  title: "",
  icon: "target",
  kind: "LIST",
  unit: "",
  perDay: null,
  until: null,
  untilName: "",
  items: [],
  order: 0,
  finishedAt: null,
  deletedAt: null,
};
const asTrackers = rowsAs(NO_TRACKER);
const trackerData = ({ fields, ...row }: NewRow<TrackerFields>) => ({
  ...row,
  ...fields,
});

export const trackerTable: Table<TrackerFields> = {
  empty: NO_TRACKER,
  isWhole: (_, { title }) => title !== "",
  read: async (tx, userId, ids) =>
    asTrackers(
      await tx.tracker.findMany({ where: { userId, id: { in: ids } } }),
    ),
  newer: async (tx, userId, revision) =>
    asTrackers(
      await tx.tracker.findMany({
        where: { userId, revision: { gt: revision } },
        orderBy: oldestFirst,
      }),
    ),
  all: async (tx, userId) =>
    asTrackers(
      await tx.tracker.findMany({
        where: { userId, deletedAt: null },
        orderBy: oldestFirst,
      }),
    ),
  async create(tx, rows) {
    const kept = await tx.tracker.count({
      where: { userId: rows[0]?.userId, deletedAt: null },
    });
    limit(kept + rows.length, PLAN_LIMITS.trackers, "trackers");
    await tx.tracker.createMany({ data: rows.map(trackerData) });
  },
  async update(tx, row) {
    const { userId, id } = row;
    await tx.tracker.update({
      where: { userId_id: { userId, id } },
      data: trackerData(row),
    });
  },
};

const NO_ENTRY: TrackerEntryFields = {
  trackerId: "",
  itemId: null,
  day: "",
  amount: 0,
  note: "",
  deletedAt: null,
};
const asEntries = rowsAs(NO_ENTRY);
const entryData = ({ fields, ...row }: NewRow<TrackerEntryFields>) => ({
  ...row,
  ...fields,
});

export const entryTable: Table<TrackerEntryFields> = {
  empty: NO_ENTRY,
  isWhole: (_, { trackerId, day }) => trackerId !== "" && day !== "",
  read: async (tx, userId, ids) =>
    asEntries(
      await tx.trackerEntry.findMany({ where: { userId, id: { in: ids } } }),
    ),
  newer: async (tx, userId, revision) =>
    asEntries(
      await tx.trackerEntry.findMany({
        where: { userId, revision: { gt: revision } },
        orderBy: oldestFirst,
      }),
    ),
  async all(tx, userId, now) {
    // Not "of the known trackers": an entry can arrive before its tracker.
    const deleted = await tx.tracker.findMany({
      where: { userId, deletedAt: { not: null } },
      select: { id: true },
    });
    return asEntries(
      await tx.trackerEntry.findMany({
        where: {
          userId,
          deletedAt: null,
          trackerId: { notIn: deleted.map(({ id }) => id) },
          OR: [
            { itemId: { not: null } },
            { day: { gte: addDays(dayKeyOf(now), -ENTRY_DAYS) } },
          ],
        },
        orderBy: oldestFirst,
      }),
    );
  },
  async create(tx, rows) {
    const kept = await tx.trackerEntry.count({
      where: { userId: rows[0]?.userId, deletedAt: null },
    });
    limit(kept + rows.length, PLAN_LIMITS.entries, "entries in your trackers");
    await tx.trackerEntry.createMany({ data: rows.map(entryData) });
  },
  async update(tx, row) {
    const { userId, id } = row;
    await tx.trackerEntry.update({
      where: { userId_id: { userId, id } },
      data: entryData(row),
    });
  },
};

const NO_SESSION: FocusFields = {
  forId: "",
  title: "",
  trackerId: null,
  roomId: null,
  startedAt: null,
  endsAt: null,
  lengthSec: 0,
  restSec: 0,
  pausedAt: null,
  answeredAt: null,
  closedAt: null,
  countedAt: null,
  deletedAt: null,
};
const asSessions = rowsAs(NO_SESSION);
const sessionData = ({ fields, ...row }: NewRow<FocusFields>) => ({
  ...row,
  ...fields,
});

export const sessionTable: Table<FocusFields> = {
  empty: NO_SESSION,
  isExact: true,
  isWhole: (_, { startedAt, endsAt }) => startedAt !== null && endsAt !== null,
  read: async (tx, userId, ids) =>
    asSessions(
      await tx.focusSession.findMany({ where: { userId, id: { in: ids } } }),
    ),
  newer: async (tx, userId, revision) =>
    asSessions(
      await tx.focusSession.findMany({
        where: { userId, revision: { gt: revision } },
        orderBy: oldestFirst,
      }),
    ),
  all: async (tx, userId, now) =>
    asSessions(
      await tx.focusSession.findMany({
        where: {
          userId,
          deletedAt: null,
          startedAt: {
            gte: new Date(now.getTime() - PLAN_LIMITS.sessionDays * DAY_MS),
          },
        },
        orderBy: oldestFirst,
      }),
    ),
  async create(tx, rows) {
    const kept = await tx.focusSession.count({
      where: { userId: rows[0]?.userId, deletedAt: null },
    });
    limit(kept + rows.length, PLAN_LIMITS.sessions, "focus sessions");
    await tx.focusSession.createMany({ data: rows.map(sessionData) });
  },
  async update(tx, row) {
    const { userId, id } = row;
    await tx.focusSession.update({
      where: { userId_id: { userId, id } },
      data: sessionData(row),
    });
  },
};

/**
 * Forgets deleted rows once every device has heard of it. The latest row of a
 * student stays in each table, because the next revision counts on from it.
 */
export async function forgetDeleted(db: Db, now: Date): Promise<number> {
  const before = new Date(now.getTime() - PLAN_LIMITS.deletedDays * DAY_MS);
  const tables = [
    Prisma.sql`"Todo"`,
    Prisma.sql`"Tracker"`,
    Prisma.sql`"TrackerEntry"`,
    Prisma.sql`"FocusSession"`,
  ];
  let count = 0;
  for (const table of tables) {
    count += await db.$executeRaw`
      delete from ${table} t
      where t."deletedAt" < ${before} and t.revision < (
        select max(l.revision) from ${table} l where l."userId" = t."userId"
      )`;
  }
  return count;
}
