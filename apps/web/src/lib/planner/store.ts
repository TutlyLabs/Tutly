import type { Unsent } from "./outbox";
import type { PlannerStorage } from "./storage";
import type { Change, SyncAnswer, SyncRequest, Todo } from "./types";
import { addChange, withAnswer, withoutSent, withUnsent } from "./outbox";

const SEND_AFTER_MS = 300;
const PER_REQUEST = 200;
const FIRST_RETRY_MS = 2_000;
const LAST_RETRY_MS = 60_000;

export interface Plan {
  todos: readonly Todo[];
  /** False only on a new device, until the first answer. */
  isReady: boolean;
  /** The last try did not reach the server. */
  isOffline: boolean;
  unsent: number;
  /** Signed in as somebody else: their plan is not shown. */
  isClosed: boolean;
}

/** The answer of the server when it did get the request. */
const codeOf = (error: unknown): string | undefined => {
  const data = (error as { data?: { code?: unknown } | null } | null)?.data;
  return typeof data?.code === "string" ? data.code : undefined;
};
const REFUSED = new Set(["BAD_REQUEST", "PRECONDITION_FAILED"]);

/**
 * The plan of one person on this device. A change is on the screen and kept
 * before `change` returns; sending it comes later and may fail as often as it
 * likes.
 */
export function createPlannerStore(
  storage: PlannerStorage,
  send: (request: SyncRequest) => Promise<SyncAnswer>,
) {
  const stored = storage.readKnown();
  let known = new Map((stored?.todos ?? []).map((todo) => [todo.id, todo]));
  let cursor = stored?.cursor ?? null;
  let unsent = storage.readUnsent();
  let state = {
    isReady: stored !== null,
    isOffline: false,
    isClosed: false,
  };

  const listeners = new Set<() => void>();
  let plan: Plan;
  const publish = () => {
    plan = {
      ...state,
      todos: withUnsent(known, unsent),
      unsent: unsent.size,
    };
    listeners.forEach((listener) => listener());
  };
  publish();

  const refused = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | null = null;
  let retryMs = FIRST_RETRY_MS;

  const schedule = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => void sync(), ms);
  };

  async function exchange(batch: [string, Unsent][]) {
    const answer = await send({
      cursor,
      sentAt: Date.now(),
      changes: batch.map(([id, { set, at }]) => ({ id, set, at })),
    });
    known = withAnswer(known, answer);
    cursor = answer.cursor;
    // Before the unsent ones go, so that they do not flicker in other tabs.
    if (answer.isAll || answer.todos.length > 0 || batch.length > 0) {
      storage.writeKnown({ cursor, todos: [...known.values()] });
    }
    unsent = new Map(unsent);
    for (const [id, sent] of batch) {
      const left = withoutSent(unsent.get(id) ?? sent, sent);
      if (left) unsent.set(id, left);
      else unsent.delete(id);
      storage.writeUnsent(id, left);
    }
    state = { isReady: true, isOffline: false, isClosed: false };
    publish();
  }

  async function run() {
    let isFirst = true;
    for (;;) {
      const batch = [...unsent]
        .filter(([id]) => !refused.has(id))
        .slice(0, PER_REQUEST);
      if (batch.length === 0 && !isFirst) return;
      isFirst = false;
      try {
        await exchange(batch);
      } catch (error) {
        if (!REFUSED.has(codeOf(error) ?? "")) throw error;
        // One bad change must not hold up the others.
        if (batch.length === 1) refused.add(batch[0]![0]);
        else if (batch.length === 0) throw error;
        else {
          for (const one of batch) {
            await exchange([one]).catch((reason: unknown) => {
              if (!REFUSED.has(codeOf(reason) ?? "")) throw reason;
              refused.add(one[0]);
            });
          }
        }
      }
    }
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
          state = {
            isReady: true,
            isOffline: code === undefined,
            isClosed,
          };
          publish();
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

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    getPlan: () => plan,

    /** On the screen and on the device when it returns. */
    change(changes: readonly Change[]) {
      if (changes.length === 0) return;
      const now = Date.now();
      unsent = new Map(unsent);
      for (const change of changes) {
        // Another tab may have changed the same todo.
        const before = storage.readUnsentOf(change.id) ?? unsent.get(change.id);
        const next = addChange(before, change, now);
        refused.delete(change.id);
        unsent.set(change.id, next);
        storage.writeUnsent(change.id, next);
      }
      publish();
      schedule(SEND_AFTER_MS);
    },

    sync,

    /** Another tab has written something. */
    hear(key: string | null) {
      const what = storage.readEvent(key);
      if (what === "unsent") unsent = storage.readUnsent();
      if (what === "known") {
        const value = storage.readKnown();
        if (!value) return;
        known = new Map(value.todos.map((todo) => [todo.id, todo]));
        cursor = value.cursor;
      }
      if (what) publish();
    },

    stop() {
      clearTimeout(timer);
      listeners.clear();
    },
  };
}

export type PlannerStore = ReturnType<typeof createPlannerStore>;
