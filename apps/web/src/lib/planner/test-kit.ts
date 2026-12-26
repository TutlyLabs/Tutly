import type {
  Change,
  FocusSession,
  Todo,
  Tracker,
  TrackerEntry,
  WorkItem,
} from "./types";

/** Saturday 26 December 2026, 16:00 in India. */
export const NOW = new Date("2026-12-26T16:00:00+05:30");

let count = 0;
export const todo = (more: Partial<Todo> = {}): Todo => ({
  id: `todo-${++count}`,
  parentId: null,
  title: "Todo",
  note: "",
  day: "2026-12-26",
  time: null,
  due: null,
  minutes: null,
  repeat: null,
  order: count,
  trackerId: null,
  doneAt: null,
  deletedAt: null,
  createdAt: NOW,
  ...more,
});

export const work = (more: Partial<WorkItem> = {}): WorkItem => {
  const id = `work-${++count}`;
  const kind = more.kind ?? "ASSIGNMENT";
  return {
    key: `${{ LIVE: "live", WATCH: "class", ASSIGNMENT: "assignment" }[kind]}:${id}`,
    kind,
    id,
    title: id,
    classNumber: 52,
    isOwn: false,
    course: { id: "course", title: "MERN" },
    heldAt: new Date("2026-12-24T10:00:00+05:30"),
    endsAt: null,
    due: null,
    isNew: false,
    hasStarted: false,
    tests: null,
    doneAt: null,
    ...more,
  };
};

/** What the todos are once the changes have been made. */
export function applied(todos: readonly Todo[], changes: readonly Change[]) {
  const after = new Map(todos.map((item) => [item.id, item]));
  for (const { id, set } of changes)
    after.set(id, { ...(after.get(id) ?? todo({ id, order: 0 })), ...set });
  return [...after.values()].filter(({ deletedAt }) => !deletedAt);
}

/** A device's storage. */
export function memoryStorage(): Storage {
  const target: Record<string, string> = {};
  const methods = {
    getItem: (key: string) => target[key] ?? null,
    setItem: (key: string, value: string) => void (target[key] = value),
    removeItem: (key: string) => void delete target[key],
  };
  return new Proxy(target, {
    get: (_, key: string) =>
      methods[key as keyof typeof methods] ?? target[key],
  }) as unknown as Storage;
}

export const tracker = (more: Partial<Tracker> = {}): Tracker => ({
  id: `tracker-${++count}`,
  title: "Tracker",
  icon: "target",
  kind: "LIST",
  unit: "problems",
  perDay: null,
  until: null,
  untilName: "",
  items: [],
  order: count,
  finishedAt: null,
  deletedAt: null,
  createdAt: new Date("2026-10-01T10:00:00+05:30"),
  ...more,
});

export const entry = (more: Partial<TrackerEntry> = {}): TrackerEntry => ({
  id: `entry-${++count}`,
  trackerId: "",
  itemId: null,
  day: "2026-12-26",
  amount: 1,
  note: "",
  deletedAt: null,
  createdAt: NOW,
  ...more,
});

export const session = (more: Partial<FocusSession> = {}): FocusSession => ({
  id: `session-${++count}`,
  forId: "todo",
  title: "DBMS record",
  trackerId: null,
  roomId: null,
  startedAt: NOW,
  endsAt: new Date(NOW.getTime() + 25 * 60_000),
  lengthSec: 25 * 60,
  restSec: 5 * 60,
  pausedAt: null,
  answeredAt: null,
  closedAt: null,
  countedAt: null,
  deletedAt: null,
  createdAt: NOW,
  ...more,
});
