import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  DraftFiles,
  DraftServer,
  DraftState,
  LocalCopy,
  SaveProblem,
  ServerDraft,
} from "./keeper";
import { addedByEditor, draftOf, withDraft } from "./files";
import { decideStart, DraftKeeper, stateAtStart } from "./keeper";
import { createDraftStore } from "./store";

const code = (text: string): DraftFiles => ({ "/index.html": text });
const STARTER = code("starter");

/** Enough of `localStorage`, with a limit that can be reached. */
function fakeStorage() {
  const items = new Map<string, string>();
  const storage = {
    limit: Infinity,
    get length() {
      return items.size;
    },
    key: (index: number) => [...items.keys()][index] ?? null,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (value.length > storage.limit) throw new Error("QuotaExceededError");
      items.set(key, value);
    },
    removeItem: (key: string) => void items.delete(key),
    clear: () => items.clear(),
  };
  return storage;
}

/** Behaves like the drafts API, for any number of tabs. */
function fakeServer(draft: ServerDraft | null = null) {
  const server = {
    draft,
    isDown: false,
    refuses: false,
    isBusy: false,
    saves: 0,
    load: vi.fn(() =>
      server.isDown
        ? Promise.reject(new Error("offline"))
        : Promise.resolve(server.draft),
    ),
    save: vi.fn(
      (
        files: DraftFiles,
        basedOn: number | null,
      ): ReturnType<DraftServer["save"]> => {
        if (server.isDown) return Promise.reject(new Error("offline"));
        if (server.refuses) return Promise.reject(new Error("too big"));
        if (server.isBusy) return Promise.reject(new Error("busy"));
        const version = server.draft?.version ?? null;
        const savedAt = new Date();
        if (version !== basedOn) {
          const outdated = { status: "OUTDATED" as const, savedAt };
          return Promise.resolve({ ...outdated, version: version ?? 0 });
        }
        server.saves += 1;
        server.draft = { files, version: (version ?? 0) + 1, savedAt };
        return Promise.resolve({
          status: "SAVED" as const,
          version: server.draft.version,
          savedAt,
        });
      },
    ),
    judge: (error: unknown): SaveProblem => {
      const { message } = error as Error;
      if (message === "busy") return { kind: "busy" };
      return message === "too big"
        ? { kind: "refused", message }
        : { kind: "offline" };
    },
  };
  return server;
}

let storage: ReturnType<typeof fakeStorage>;
let server: ReturnType<typeof fakeServer>;

/** Opens the playground in a new tab, as the screen does. */
async function openTab(tabId: string) {
  const store = createDraftStore(storage as unknown as Storage, {
    userId: "u1",
    place: "assignment:a1",
    tabId,
  });
  const start = decideStart(
    await server.load().catch(() => "unreachable" as const),
    store.read(),
  );
  const states: DraftState[] = [stateAtStart(start)];
  let shown = start.files ?? STARTER;
  const keeper = new DraftKeeper({
    server,
    store,
    start,
    files: shown,
    onState: (state) => states.push(state),
    onReplace: (files) => (shown = files),
  });
  keeper.open();
  return {
    keeper,
    type: (text: string) => {
      shown = code(text);
      keeper.change(shown);
    },
    get text() {
      return shown["/index.html"];
    },
    get state() {
      return states[states.length - 1]!.kind;
    },
    states,
  };
}

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const onServer = () => server.draft?.files["/index.html"];

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-16T10:00:00Z") });
  storage = fakeStorage();
  server = fakeServer();
});
afterEach(() => vi.useRealTimers());

describe("a draft", () => {
  it("is saved shortly after typing stops, and only once", async () => {
    const tab = await openTab("a");
    expect(tab.state).toBe("idle");
    for (const text of ["h", "he", "hey"]) {
      tab.type(text);
      await wait(500);
    }
    expect(server.saves).toBe(0);
    await wait(2_500);
    expect(tab.state).toBe("saved");
    expect(server).toMatchObject({ saves: 1 });
    expect(onServer()).toBe("hey");
    await wait(60_000);
    expect(server.saves).toBe(1);
  });

  it("does not wait for a pause that never comes", async () => {
    const tab = await openTab("a");
    for (let second = 0; second < 60; second++) {
      tab.type(`text ${second}`);
      await wait(1_000);
    }
    expect(server.saves).toBeGreaterThanOrEqual(2);
    expect(server.saves).toBeLessThanOrEqual(4);
  });

  it("is in the browser before the server has it, and gone after", async () => {
    const tab = await openTab("a");
    tab.type("typed");
    expect(storage.length).toBe(1);
    await wait(2_500);
    expect(storage.length).toBe(0);
  });

  it("survives a crash right after the last key", async () => {
    const tab = await openTab("a");
    tab.type("almost lost");
    tab.keeper.close();
    const next = await openTab("b");
    expect(next.text).toBe("almost lost");
    await wait(0);
    expect(onServer()).toBe("almost lost");
    expect(storage.length).toBe(0);
  });

  it("keeps what is typed while a save is on its way", async () => {
    const tab = await openTab("a");
    let answer: () => void = () => undefined;
    const slow = new Promise<void>((resolve) => (answer = resolve));
    const { save } = server;
    const real = save.getMockImplementation()!;
    save.mockImplementationOnce(async (files, basedOn) => {
      await slow;
      return real(files, basedOn);
    });
    tab.type("one");
    await wait(2_500);
    tab.type("one two");
    answer();
    await wait(0);
    expect(onServer()).toBe("one");
    expect(storage.length).toBe(1);
    await wait(2_500);
    expect(onServer()).toBe("one two");
    expect(storage.length).toBe(0);
  });
});

describe("without a connection", () => {
  it("has everything on the server before it is shared", async () => {
    const tab = await openTab("a");
    let answer = () => {};
    server.save.mockImplementationOnce(async (files) => {
      await new Promise<void>((resolve) => (answer = resolve));
      const savedAt = new Date();
      server.draft = { files, version: 1, savedAt };
      return { status: "SAVED", version: 1, savedAt };
    });
    tab.keeper.change(code("first"));
    void tab.keeper.flush();
    tab.keeper.change(code("first and second"));
    let isSettled = false;
    const settled = tab.keeper.settle().then(() => (isSettled = true));
    await Promise.resolve();
    expect(isSettled).toBe(false);
    answer();
    await settled;
    expect(server.draft?.files).toEqual(code("first and second"));
  });

  it("keeps the work here and sends it when the connection is back", async () => {
    const tab = await openTab("a");
    server.isDown = true;
    tab.type("on the train");
    await wait(2_500);
    expect(tab.states.slice(-1)).toEqual([{ kind: "local", problem: null }]);
    await wait(120_000);
    // Tries less and less often.
    expect(server.save.mock.calls.length).toBeLessThan(8);
    server.isDown = false;
    await tab.keeper.flush();
    expect(tab.state).toBe("saved");
    expect(onServer()).toBe("on the train");
  });

  it("opens with the work from this device", async () => {
    server.isDown = true;
    const tab = await openTab("a");
    tab.type("offline work");
    await wait(2_500);
    tab.keeper.close();
    const next = await openTab("b");
    expect(next.text).toBe("offline work");
    server.isDown = false;
    await wait(60_000);
    expect(onServer()).toBe("offline work");
  });

  it("asks when the server turns out to have a draft after all", async () => {
    server = fakeServer({
      files: code("from the lab"),
      version: 4,
      savedAt: new Date(),
    });
    server.isDown = true;
    const tab = await openTab("a");
    tab.type("typed blind");
    server.isDown = false;
    await wait(2_500);
    expect(tab.state).toBe("conflict");
    expect(onServer()).toBe("from the lab");
    expect(storage.length).toBe(1);
  });

  it("keeps the work of two tabs apart", async () => {
    server.isDown = true;
    const [first, second] = [await openTab("a"), await openTab("b")];
    first.type("first tab");
    await wait(10);
    second.type("second tab");
    first.keeper.close();
    second.keeper.close();
    expect(storage.length).toBe(2);
    server.isDown = false;
    const next = await openTab("c");
    await wait(0);
    expect(onServer()).toBe("second tab");
    next.keeper.close();
    // The other one is still there and is offered next.
    const later = await openTab("d");
    expect(later.text).toBe("first tab");
    expect(later.state).toBe("conflict");
    expect(onServer()).toBe("second tab");
  });

  it("says so when the server will not take it, without asking again", async () => {
    const tab = await openTab("a");
    server.refuses = true;
    tab.type("far too much");
    await wait(300_000);
    expect(tab.states.slice(-1)).toEqual([
      { kind: "local", problem: "too big" },
    ]);
    expect(server.save).toHaveBeenCalledTimes(1);
    expect(storage.length).toBe(1);
  });

  it("warns when neither the server nor the browser can keep it", async () => {
    const tab = await openTab("a");
    server.isDown = true;
    storage.limit = 10;
    tab.type("nowhere to go");
    await wait(2_500);
    expect(tab.state).toBe("unsaved");
    expect(tab.keeper.isSafe).toBe(false);
    server.isDown = false;
    await wait(10_000);
    expect(tab.state).toBe("saved");
  });
});

describe("starting over", () => {
  it("puts the starter code back, and can be undone", async () => {
    const tab = await openTab("a");
    tab.type("an hour of work");
    await wait(2_500);
    const before = tab.keeper.current;
    tab.keeper.replaceWith(STARTER);
    expect(tab.text).toBe("starter");
    await wait(2_500);
    expect(onServer()).toBe("starter");
    tab.keeper.replaceWith(before);
    expect(tab.text).toBe("an hour of work");
    await wait(2_500);
    expect(onServer()).toBe("an hour of work");
  });
});

describe("leaving and coming back", () => {
  it("shows when it was last saved", async () => {
    const tab = await openTab("a");
    tab.type("done for today");
    await wait(2_500);
    const at = server.draft!.savedAt;
    tab.keeper.close();
    const next = await openTab("b");
    expect(next.states).toEqual([{ kind: "saved", at }]);
  });

  it("keeps newer work when an old save is confirmed late", async () => {
    const first = await openTab("a");
    first.type("one");
    const leaving = first.keeper.flush();
    first.keeper.close();
    const again = await openTab("a");
    again.type("one two");
    await leaving;
    expect(storage.length).toBe(1);
    again.keeper.close();
    expect((await openTab("a")).text).toBe("one two");
  });

  it("waits for its turn when the server was asked too soon", async () => {
    const tab = await openTab("a");
    server.isBusy = true;
    tab.type("quick");
    await wait(2_500);
    expect(tab.state).toBe("saving");
    server.isBusy = false;
    await wait(3_000);
    expect(tab.state).toBe("saved");
  });
});

describe("two tabs", () => {
  const openTwo = async () => {
    const [first, second] = [await openTab("a"), await openTab("b")];
    first.type("first");
    await wait(2_500);
    return { first, second };
  };

  it("never overwrite each other without asking", async () => {
    const { first, second } = await openTwo();
    second.type("second");
    await wait(2_500);
    expect(second.state).toBe("conflict");
    expect(onServer()).toBe("first");
    // Typing goes on meanwhile and stays safe in the browser.
    second.type("second, longer");
    await wait(30_000);
    expect(onServer()).toBe("first");
    expect(second.keeper.current).toEqual(code("second, longer"));
    expect(storage.length).toBe(1);
    expect(first.state).toBe("saved");
  });

  it("can go on with what is here, and take that back", async () => {
    const { second } = await openTwo();
    second.type("second");
    await wait(2_500);
    const discarded = second.keeper.resolve("mine");
    await wait(0);
    expect(onServer()).toBe("second");
    expect(discarded).toEqual(code("first"));
    second.keeper.change(discarded!);
    await wait(2_500);
    expect(onServer()).toBe("first");
  });

  it("can go on with the other version, and take that back", async () => {
    const { second } = await openTwo();
    second.type("second");
    await wait(2_500);
    const discarded = second.keeper.resolve("other");
    expect(second.text).toBe("first");
    expect(second.state).toBe("saved");
    expect(discarded).toEqual(code("second"));
    second.type("first, and more");
    await wait(2_500);
    expect(second.state).toBe("saved");
    expect(onServer()).toBe("first, and more");
  });

  it("follow each other while nothing is unsaved", async () => {
    const { second } = await openTwo();
    await second.keeper.refresh();
    expect(second.text).toBe("first");
    second.type("first and second");
    await wait(2_500);
    expect(second.state).toBe("saved");
    expect(onServer()).toBe("first and second");
  });

  it("do not replace what is being typed", async () => {
    const { second } = await openTwo();
    const answer = second.keeper.refresh();
    second.type("typing right now");
    await answer;
    expect(second.text).toBe("typing right now");
  });

  it("have no conflict over the same code", async () => {
    const { second } = await openTwo();
    second.type("first");
    await wait(2_500);
    expect(second.state).toBe("saved");
  });

  it("start again when the draft was deleted elsewhere", async () => {
    const { first } = await openTwo();
    server.draft = null;
    first.type("first again");
    await wait(2_600);
    expect(onServer()).toBe("first again");
    expect(server.draft).toMatchObject({ version: 1 });
  });
});

describe("opening", () => {
  const draft = (text: string, version: number): ServerDraft => ({
    files: code(text),
    version,
    savedAt: new Date(),
  });
  const local = (text: string, basedOn: number | null): LocalCopy => ({
    files: code(text),
    basedOn,
    changedAt: 1,
  });

  it.each([
    ["nothing", null, null, null, false, false],
    ["the server's draft", draft("s", 3), null, "s", false, false],
    [
      "unsaved work on top of it",
      draft("s", 3),
      local("l", 3),
      "l",
      true,
      false,
    ],
    ["the same on both", draft("s", 3), local("s", 2), "s", false, false],
    ["two versions", draft("s", 3), local("l", 2), "l", true, true],
    ["a lost draft", null, local("l", 2), "l", true, false],
    ["no server", "unreachable" as const, local("l", 2), "l", true, false],
  ])("with %s", (_, onTheServer, here, text, isAhead, asks) => {
    const start = decideStart(onTheServer, here);
    expect(start.files?.["/index.html"] ?? null).toBe(text);
    expect(start.isAhead).toBe(isAhead);
    expect(start.other !== null).toBe(asks);
  });

  it("ignores a broken copy and other people's work", () => {
    storage.setItem("tutly:draft:u1:assignment:a1:x", "{broken");
    storage.setItem(
      "tutly:draft:u2:assignment:a1:x",
      JSON.stringify(local("not yours", 1)),
    );
    const store = createDraftStore(storage as unknown as Storage, {
      userId: "u1",
      place: "assignment:a1",
      tabId: "t",
    });
    expect(store.read()).toBeNull();
    store.clear();
    expect(storage.length).toBe(2);
  });
});

describe("files of the assignment", () => {
  const all = () => true;
  const starter = {
    "/index.html": { code: "starter", active: true },
    "/style.css": "p {}",
    "/tests.js": { code: "secret", hidden: true },
    "/data.js": { code: "locked", readOnly: true },
  };

  it("are not part of a draft", () => {
    expect(draftOf(starter, all)).toEqual({
      "/index.html": "starter",
      "/style.css": "p {}",
    });
    const onlyPage = (path: string) => path === "/index.html";
    expect(draftOf(starter, onlyPage)).toEqual({ "/index.html": "starter" });
  });

  it("stay as the teacher has them now", () => {
    const draft = {
      "/index.html": "mine",
      "/new.js": "added",
      "/data.js": "tampered",
    };
    expect(withDraft(starter, draft, all)).toEqual({
      "/tests.js": { code: "secret", hidden: true },
      "/data.js": { code: "locked", readOnly: true },
      "/index.html": { code: "mine", active: true },
      "/new.js": { code: "added" },
    });
    const notStyle = (path: string) => path !== "/style.css";
    expect(
      withDraft(starter, { "/style.css": "old" }, notStyle)["/style.css"],
    ).toEqual({ code: "p {}" });
  });

  it("come back the same after saving", () => {
    const draft = draftOf(starter, all);
    expect(draftOf(withDraft(starter, draft, all), all)).toEqual(draft);
  });

  it("leaves out what only the editor added, until it is changed", () => {
    const given = { "/App.js": "mine" };
    const shown = { ...given, "/index.js": "entry", "/package.json": "{}" };
    const added = addedByEditor(shown, given);
    expect(draftOf(shown, all, added)).toEqual(given);
    const edited = { ...shown, "/index.js": "my entry" };
    expect(draftOf(edited, all, added)).toEqual({
      "/App.js": "mine",
      "/index.js": "my entry",
    });
  });
});
