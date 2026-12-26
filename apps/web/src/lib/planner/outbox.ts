import type { Change, Fields, Kind, Rows, SyncAnswer } from "./types";

/** Changes of one row that the server has not confirmed yet. */
export interface Unsent<K extends Kind = Kind> {
  set: Partial<Fields<K>>;
  /** When each field was changed, by the clock of this device. */
  at: Record<string, number>;
}

export const KINDS = [
  "todos",
  "trackers",
  "entries",
  "sessions",
] as const satisfies Kind[];

/** Something for each kind of row. */
export const forKinds = <T extends Record<Kind, unknown>>(
  make: <K extends Kind>(kind: K) => T[K],
): T => Object.fromEntries(KINDS.map((kind) => [kind, make(kind)])) as T;

/** The fields of a row that the server has not seen. */
const EMPTY: { [K in Kind]: Fields<K> } = {
  todos: {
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
  },
  trackers: {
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
  },
  entries: {
    trackerId: "",
    itemId: null,
    day: "",
    amount: 0,
    note: "",
    deletedAt: null,
  },
  sessions: {
    forId: "",
    title: "",
    trackerId: null,
    startedAt: null,
    endsAt: null,
    lengthSec: 0,
    restSec: 0,
    pausedAt: null,
    answeredAt: null,
    closedAt: null,
    countedAt: null,
    deletedAt: null,
  },
};

export function addChange<K extends Kind>(
  before: Unsent<K> | undefined,
  { set }: Change<K>,
  now: number,
): Unsent<K> {
  const at = Object.fromEntries(Object.keys(set).map((name) => [name, now]));
  return { set: { ...before?.set, ...set }, at: { ...before?.at, ...at } };
}

/** What is left after `sent` was confirmed: fields changed since then. */
export function withoutSent<K extends Kind>(
  now: Unsent<K>,
  sent: Unsent<K>,
): Unsent<K> | undefined {
  const isLeft = ([name]: [string, unknown]) => now.at[name] !== sent.at[name];
  const set = Object.entries(now.set).filter(isLeft);
  if (set.length === 0) return undefined;
  return {
    set: Object.fromEntries(set) as Partial<Fields<K>>,
    at: Object.fromEntries(Object.entries(now.at).filter(isLeft)),
  };
}

/** What the server knows with one's own unsent changes on top. */
export function withUnsent<K extends Kind>(
  kind: K,
  known: ReadonlyMap<string, Rows[K]>,
  unsent: ReadonlyMap<string, Unsent<K>>,
): Rows[K][] {
  const rows = new Map(known);
  for (const [id, { set, at }] of unsent) {
    const before = known.get(id) ?? {
      ...EMPTY[kind],
      id,
      createdAt: new Date(Math.min(...Object.values(at))),
    };
    rows.set(id, { ...before, ...set } as Rows[K]);
  }
  return [...rows.values()].filter(({ deletedAt }) => !deletedAt);
}

export function withAnswer<K extends Kind>(
  known: ReadonlyMap<string, Rows[K]>,
  news: readonly Rows[K][],
  isAll: SyncAnswer["isAll"],
): Map<string, Rows[K]> {
  const next = new Map(isAll ? [] : known);
  for (const row of news) {
    if (row.deletedAt) next.delete(row.id);
    else next.set(row.id, row);
  }
  return next;
}
