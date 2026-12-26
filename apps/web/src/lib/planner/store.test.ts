import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SyncAnswer, SyncRequest, Todo } from "./types";
import { storageOf } from "./storage";
import { createPlannerStore } from "./store";
import { memoryStorage, todo } from "./test-kit";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const refusal = (code: string) =>
  Object.assign(new Error(code), { data: { code } });

const answer = (more: Partial<SyncAnswer> = {}): SyncAnswer => ({
  cursor: "9",
  now: new Date(),
  isAll: false,
  todos: [],
  trackers: [],
  entries: [],
  sessions: [],
  ...more,
});

/** A server that takes every change. */
function setup() {
  const server = new Map<string, Todo>();
  let revision = 0;
  const send = vi.fn((request: SyncRequest): Promise<SyncAnswer> => {
    const todos = request.todos!.map(({ id, set }) => {
      const next = { ...(server.get(id) ?? todo({ id })), ...set } as Todo;
      server.set(id, next);
      return next;
    });
    revision += 1;
    return Promise.resolve(answer({ cursor: `${revision}`, todos }));
  });
  const area = memoryStorage();
  const open = () =>
    createPlannerStore(
      storageOf("me", () => area),
      send,
    );
  return { server, send, area, open };
}

const titles = (store: ReturnType<typeof createPlannerStore>) =>
  store.getPlan().todos.map(({ title }) => title);
const add = (id: string) => [{ id, set: { title: id } }];

describe("a device with a wrong clock", () => {
  const HOUR = 60 * 60_000;
  it.each([
    ["learns how wrong it is", 2 * HOUR, 2 * HOUR],
    ["does not mind a slow answer", 600, 0],
  ])("%s", async (_name, ahead, offset) => {
    const { open, send } = setup();
    const now = new Date(Date.now() + ahead);
    send.mockResolvedValueOnce(answer({ now, isAll: true }));
    const store = open();
    await store.sync();
    expect(store.getPlan().offset).toBe(offset);
    // Known again before the first answer after a reload.
    expect(open().getPlan().offset).toBe(offset);
  });
});

describe("a change", () => {
  it("is there at once, and sent a moment later", async () => {
    const { open, send, server } = setup();
    const store = open();
    const listener = vi.fn();
    store.subscribe(listener);
    store.change({ todos: add("a") });
    expect(titles(store)).toEqual(["a"]);
    expect(store.getPlan()).toMatchObject({ isReady: false, unsent: 1 });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);
    expect(server.get("a")?.title).toBe("a");
    expect(store.getPlan()).toMatchObject({ isReady: true, unsent: 0 });
  });

  it("survives a tab that is closed right after it", async () => {
    const { open, server } = setup();
    open().change({ todos: add("a") });
    const next = open();
    expect(titles(next)).toEqual(["a"]);
    await next.sync();
    expect([...server.keys()]).toEqual(["a"]);
  });

  it("waits for the connection, however long that takes", async () => {
    const { open, send, server } = setup();
    const store = open();
    send.mockRejectedValue(new TypeError("Failed to fetch"));
    store.change({ todos: add("a") });
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    store.change({ todos: add("b") });
    expect(store.getPlan()).toMatchObject({ isOffline: true, unsent: 2 });
    expect(titles(store)).toEqual(["a", "b"]);
    // About once a minute, not a storm.
    expect(send.mock.calls.length).toBeLessThan(20);

    send.mockReset();
    send.mockImplementation(({ todos }) => {
      todos!.forEach(({ id }) => server.set(id, todo({ id })));
      return Promise.resolve(answer());
    });
    await store.sync();
    expect([...server.keys()]).toEqual(["a", "b"]);
    expect(store.getPlan()).toMatchObject({ isOffline: false, unsent: 0 });
  });

  it("is not lost when it comes while another is on its way", async () => {
    const { open, send, server } = setup();
    const store = open();
    store.change({ todos: add("a") });
    let finish: () => void = () => undefined;
    const slow = send.getMockImplementation()!;
    send.mockImplementationOnce(async (request) => {
      await new Promise<void>((resolve) => (finish = resolve));
      return slow(request);
    });
    const syncing = store.sync();
    await vi.advanceTimersByTimeAsync(10);
    store.change({ todos: [{ id: "a", set: { title: "newer" } }] });
    finish();
    await syncing;
    expect(titles(store)).toEqual(["newer"]);
    expect(server.get("a")?.title).toBe("newer");
  });

  it("that the server refuses does not hold up the others", async () => {
    const { open, send, server } = setup();
    const store = open();
    const accept = send.getMockImplementation()!;
    send.mockImplementation((request) =>
      request.todos!.some(({ id }) => id === "bad")
        ? Promise.reject(refusal("BAD_REQUEST"))
        : accept(request),
    );
    store.change({ todos: [...add("a"), ...add("bad"), ...add("b")] });
    await store.sync();
    expect([...server.keys()]).toEqual(["a", "b"]);
    expect(titles(store).sort()).toEqual(["a", "b", "bad"]);
    expect(store.getPlan().unsent).toBe(1);
    // It is not tried again and again.
    const calls = send.mock.calls.length;
    await store.sync();
    expect(send.mock.calls.length).toBe(calls + 1);
  });
});

describe("the plan", () => {
  it("is there without a connection once it was read", async () => {
    const { open, send } = setup();
    const store = open();
    expect(store.getPlan().isReady).toBe(false);
    send.mockResolvedValueOnce(
      answer({
        cursor: "1",
        isAll: true,
        todos: [todo({ title: "Kept", doneAt: new Date("2026-12-26") })],
      }),
    );
    await store.sync();
    const next = open();
    expect(next.getPlan()).toMatchObject({
      isReady: true,
      todos: [{ title: "Kept", doneAt: new Date("2026-12-26") }],
    });
    await next.sync();
    expect(send.mock.lastCall?.[0].cursor).toBe("1");
  });

  it("forgets what the server no longer has, but nothing unsent", async () => {
    const { open, send } = setup();
    const store = open();
    store.change({ todos: add("a") });
    await store.sync();
    send.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    store.change({ todos: add("unsent") });
    await store.sync();
    send.mockResolvedValueOnce(answer({ isAll: true }));
    const syncing = store.sync();
    store.change({ todos: add("just now") });
    await syncing;
    expect(titles(store)).not.toContain("a");
    expect(titles(store)).toContain("just now");
  });

  it("is the same in two tabs", async () => {
    const { open, area, send } = setup();
    const [one, two] = [open(), open()];
    const keys = () => Object.keys(area);
    one.change({ todos: add("a") });
    keys().forEach((key) => two.hear(key));
    expect(titles(two)).toEqual(["a"]);
    two.change({ todos: [{ id: "a", set: { note: "from two" } }] });
    keys().forEach((key) => one.hear(key));
    expect(one.getPlan().todos).toMatchObject([
      { title: "a", note: "from two" },
    ]);
    await one.sync();
    expect(send.mock.lastCall?.[0].todos).toMatchObject([
      { set: { title: "a", note: "from two" } },
    ]);
  });

  it("closes for somebody who is signed in as the owner", async () => {
    const { open, send } = setup();
    send.mockRejectedValue(refusal("FORBIDDEN"));
    const store = open();
    await store.sync();
    expect(store.getPlan()).toMatchObject({ isClosed: true, isOffline: false });
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("still works when nothing can be stored", async () => {
    const { send } = setup();
    const store = createPlannerStore(
      storageOf("me", () => {
        throw new Error("Storage is off");
      }),
      send,
    );
    store.change({ todos: add("a") });
    store.change({ todos: [{ id: "a", set: { note: "b" } }] });
    expect(store.getPlan().todos).toMatchObject([{ title: "a", note: "b" }]);
    await store.sync();
    expect(store.getPlan().unsent).toBe(0);
  });
});
