import type { Unsent } from "./outbox";
import type { PlannerStorage } from "./storage";
import type {
  Change,
  Changes,
  Kind,
  Rows,
  SyncAnswer,
  SyncRequest,
} from "./types";
import {
  addChange,
  KINDS,
  withAnswer,
  withoutSent,
  withUnsent,
} from "./outbox";

const SEND_AFTER_MS = 300;
/** Of each kind in one request. */
const PER_REQUEST = 200;
const FIRST_RETRY_MS = 2_000;
const LAST_RETRY_MS = 60_000;

export interface Plan {
  todos: readonly Rows["todos"][];
  trackers: readonly Rows["trackers"][];
  entries: readonly Rows["entries"][];
  /** False only on a new device, until the first answer. */
  isReady: boolean;
  /** The last try did not reach the server. */
  isOffline: boolean;
  unsent: number;
  /** Signed in as somebody else: their plan is not shown. */
  isClosed: boolean;
}

type KnownRows = { [K in Kind]: ReadonlyMap<string, Rows[K]> };
type UnsentRows = { [K in Kind]: ReadonlyMap<string, Unsent<K>> };

/** The answer of the server when it did get the request. */
const codeOf = (error: unknown): string | undefined => {
  const data = (error as { data?: { code?: unknown } | null } | null)?.data;
  return typeof data?.code === "string" ? data.code : undefined;
};
const isRefusal = (error: unknown) =>
  ["BAD_REQUEST", "PRECONDITION_FAILED"].includes(codeOf(error) ?? "");

/** One row that waits to be sent. */
interface Waiting {
  kind: Kind;
  id: string;
  unsent: Unsent;
}
const nameOf = ({ kind, id }: Pick<Waiting, "kind" | "id">) => `${kind} ${id}`;

/**
 * The plan of one person on this device. A change is on the screen and kept
 * before `change` returns; sending it comes later and may fail as often as it
 * likes.
 */
export function createPlannerStore(
  storage: PlannerStorage,
  send: (request: SyncRequest) => Promise<SyncAnswer>,
) {
  const byId = <T extends { id: string }>(rows: readonly T[] = []) =>
    new Map(rows.map((row) => [row.id, row]));
  const readKnown = (): KnownRows | null => {
    const stored = storage.readKnown();
    if (!stored) return null;
    cursor = stored.cursor;
    return {
      todos: byId(stored.todos),
      trackers: byId(stored.trackers),
      entries: byId(stored.entries),
    };
  };
  const readUnsent = (): UnsentRows => ({
    todos: storage.readUnsent("todos"),
    trackers: storage.readUnsent("trackers"),
    entries: storage.readUnsent("entries"),
  });

  let cursor: string | null = null;
  const stored = readKnown();
  let known: KnownRows = stored ?? {
    todos: new Map(),
    trackers: new Map(),
    entries: new Map(),
  };
  let unsent = readUnsent();
  let state = {
    isReady: stored !== null,
    isOffline: false,
    isClosed: false,
  };

  const listeners = new Set<() => void>();
  const view = <K extends Kind>(kind: K) =>
    withUnsent(kind, known[kind], unsent[kind]);
  const count = () => KINDS.reduce((sum, kind) => sum + unsent[kind].size, 0);
  let plan: Plan = {
    ...state,
    todos: view("todos"),
    trackers: view("trackers"),
    entries: view("entries"),
    unsent: count(),
  };
  /** Lists that did not change stay the same object, for the pages. */
  const publish = (changed: readonly Kind[]) => {
    plan = { ...plan, ...state, unsent: count() };
    if (changed.includes("todos")) plan.todos = view("todos");
    if (changed.includes("trackers")) plan.trackers = view("trackers");
    if (changed.includes("entries")) plan.entries = view("entries");
    listeners.forEach((listener) => listener());
  };

  const refused = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | null = null;
  let retryMs = FIRST_RETRY_MS;

  const schedule = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => void sync(), ms);
  };

  const waiting = (): Waiting[] =>
    KINDS.flatMap((kind) =>
      [...unsent[kind]]
        .map(([id, value]): Waiting => ({ kind, id, unsent: value }))
        .filter((row) => !refused.has(nameOf(row)))
        .slice(0, PER_REQUEST),
    );

  const setUnsent = (kind: Kind, id: string, value: Unsent | undefined) => {
    const rows = new Map<string, Unsent>(
      unsent[kind] as ReadonlyMap<string, Unsent>,
    );
    if (value) rows.set(id, value);
    else rows.delete(id);
    unsent = { ...unsent, [kind]: rows };
    storage.writeUnsent(kind, id, value);
  };

  async function exchange(batch: readonly Waiting[]) {
    const of = <K extends Kind>(kind: K) =>
      batch
        .filter((row) => row.kind === kind)
        .map(({ id, unsent: { set, at } }) => ({ id, set, at }));
    const answer = await send({
      cursor,
      sentAt: Date.now(),
      todos: of("todos"),
      trackers: of("trackers"),
      entries: of("entries"),
    } as SyncRequest);
    const { isAll } = answer;
    known = {
      todos: withAnswer<"todos">(known.todos, answer.todos, isAll),
      trackers: withAnswer<"trackers">(known.trackers, answer.trackers, isAll),
      entries: withAnswer<"entries">(known.entries, answer.entries, isAll),
    };
    cursor = answer.cursor;
    const changed = KINDS.filter(
      (kind) =>
        isAll ||
        answer[kind].length > 0 ||
        batch.some((row) => row.kind === kind),
    );
    // Before the unsent ones go, so that they do not flicker in other tabs.
    if (changed.length > 0) {
      storage.writeKnown({
        cursor,
        todos: [...known.todos.values()],
        trackers: [...known.trackers.values()],
        entries: [...known.entries.values()],
      });
    }
    for (const { kind, id, unsent: sent } of batch) {
      const now: Unsent = unsent[kind].get(id) ?? sent;
      setUnsent(kind, id, withoutSent(now, sent));
    }
    state = { isReady: true, isOffline: false, isClosed: false };
    publish(changed);
  }

  /** One bad change must not hold up the others. */
  async function exchangeOneByOne(batch: readonly Waiting[]) {
    for (const row of batch) {
      try {
        await exchange([row]);
      } catch (error) {
        if (!isRefusal(error)) throw error;
        refused.add(nameOf(row));
      }
    }
  }

  async function run() {
    let batch = waiting();
    do {
      try {
        await exchange(batch);
      } catch (error) {
        if (!isRefusal(error) || batch.length === 0) throw error;
        await exchangeOneByOne(batch);
      }
      batch = waiting();
    } while (batch.length > 0);
  }

  /** Sends what is waiting and asks for news. One at a time. */
  function sync(): Promise<void> {
    clearTimeout(timer);
    running ??= run()
      .then(
        () => {
          retryMs = FIRST_RETRY_MS;
        },
        (error: unknown) => {
          const code = codeOf(error);
          const isClosed = code === "FORBIDDEN" || code === "UNAUTHORIZED";
          state = { isReady: true, isOffline: code === undefined, isClosed };
          publish([]);
          if (isClosed) return;
          schedule(retryMs);
          retryMs = Math.min(LAST_RETRY_MS, retryMs * 2);
        },
      )
      .finally(() => {
        running = null;
      });
    return running;
  }

  function changeKind<K extends Kind>(
    kind: K,
    changes: readonly Change<K>[],
    now: number,
  ) {
    for (const change of changes) {
      const { id } = change;
      const waits: ReadonlyMap<string, Unsent<K>> = unsent[kind];
      // Another tab may have changed the same row.
      const before = storage.readUnsentOf(kind, id) ?? waits.get(id);
      refused.delete(nameOf({ kind, id }));
      setUnsent(kind, id, addChange(before, change, now) as Unsent);
    }
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    getPlan: () => plan,

    /** On the screen and on the device when it returns. */
    change({ todos = [], trackers = [], entries = [] }: Changes) {
      const lists = { todos, trackers, entries };
      const changed = KINDS.filter((kind) => lists[kind].length > 0);
      if (changed.length === 0) return;
      const now = Date.now();
      changeKind("todos", todos, now);
      changeKind("trackers", trackers, now);
      changeKind("entries", entries, now);
      publish(changed);
      schedule(SEND_AFTER_MS);
    },

    sync,

    /** Another tab has written something. */
    hear(key: string | null) {
      const what = storage.readEvent(key);
      if (!what) return;
      if (what === "unsent") unsent = readUnsent();
      else known = readKnown() ?? known;
      publish(KINDS);
    },

    stop() {
      clearTimeout(timer);
      listeners.clear();
    },
  };
}

export type PlannerStore = ReturnType<typeof createPlannerStore>;
