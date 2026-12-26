import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { HandedIn, TestServer, TestState, Unsent } from "./session";
import { createSession } from "./session";

const MINUTE = 60_000;
const START = new Date("2026-12-28T04:30:00Z").getTime();

/** A server as strict as the real one, with a cable that can be pulled. */
function createWorld({ minutes = 30 } = {}) {
  let kept: Unsent | null = null;
  const world = {
    isOnline: true,
    /** The next answer of the server gets lost on the way back. */
    losesAnswer: false,
    failsLate: false,
    endsAt: START + minutes * MINUTE,
    answers: {} as Record<string, unknown>,
    events: [] as string[],
    late: null as { answers: object; offlineSince: Date | null } | null,
    handedIn: null as HandedIn | null,
    tab: "a",
    calls: 0,
    state: null as unknown as TestState,
    kept: () => kept,
  };
  const close = (by: HandedIn["by"], at = Date.now()) => {
    world.handedIn ??= {
      at: new Date(at),
      by,
      teacher: null,
      answered: Object.keys(world.answers).length,
      questions: 3,
    };
    return { state: "HANDED_IN" as const, handedIn: world.handedIn };
  };
  const serverFor = (tab: string): TestServer => {
    const save = async (
      changes: Parameters<TestServer["save"]>[0]["changes"],
      handIn?: HandedIn["by"],
    ) => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      world.calls += 1;
      if (!world.isOnline) throw new Error("Failed to fetch");
      if (world.handedIn) return close(null);
      if (Date.now() > world.endsAt + 10_000)
        return close("time", world.endsAt);
      if (tab !== world.tab) return { state: "ELSEWHERE" as const };
      Object.assign(world.answers, changes.answers);
      world.events.push(...(changes.events ?? []).map(({ kind }) => kind));
      if (handIn) {
        const answer = close(handIn);
        if (!world.losesAnswer) return answer;
        world.losesAnswer = false;
        throw new Error("Failed to fetch");
      }
      return {
        state: "SAVED" as const,
        now: new Date(),
        endsAt: new Date(world.endsAt),
        messages: [],
      };
    };
    return {
      save: ({ changes }) => save(changes),
      handIn: ({ changes, isTimeOver }) =>
        // Before the end it does not believe that the time is over.
        isTimeOver && Date.now() < world.endsAt - 5_000
          ? save(changes)
          : save(changes, isTimeOver ? "time" : "student"),
      sendLate: async (late) => {
        if (!world.isOnline || world.failsLate)
          throw new Error("Failed to fetch");
        world.late = late;
        return {
          answers: Object.keys(late.answers).length,
          handedIn: world.handedIn!,
        };
      },
    };
  };
  const open = (tab = "a") => {
    world.tab = tab;
    return createSession({
      paper: {
        sittingId: "s1",
        now: new Date(),
        endsAt: new Date(world.endsAt),
        answers: { ...(world.answers as Record<string, number[]>) },
        later: [],
        messages: [],
      },
      server: serverFor(tab),
      keeper: {
        read: () => structuredClone(kept),
        write: (unsent) => (kept = structuredClone(unsent)),
      },
      clock: () => Date.now(),
      onChange: (state) => (world.state = state),
    });
  };
  return { world, open };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});
afterEach(() => vi.useRealTimers());

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe("writing a test", () => {
  it("saves a moment after an answer, and says when it is there", async () => {
    const { world, open } = createWorld();
    const session = open();
    session.answer(1, [2]);
    expect(world.state).toMatchObject({ saving: "saving" });
    expect(world.kept()?.answers).toEqual({ "1": [2] });
    await pass(800);
    expect(world.answers).toEqual({ "1": [2] });
    expect(world.state.saving).toBe("saved");
    expect(world.kept()).toBeNull();
  });

  it("sends fast typing once, and never loses the last letter", async () => {
    const { world, open } = createWorld();
    const session = open();
    for (const text of ["w", "wh", "why"]) {
      session.answer(2, text);
      await pass(100);
    }
    await pass(620);
    // Written while the save before is still on its way.
    session.answer(2, "why?");
    await pass(2_000);
    expect(world.answers).toEqual({ "2": "why?" });
    expect(world.calls).toBe(2);
  });

  it("says every 15 seconds that it is still open, not more", async () => {
    const { world, open } = createWorld();
    open();
    await pass(61_000);
    expect(world.calls).toBe(4);
  });

  it("notices more time and moves the end", async () => {
    const { world, open } = createWorld({ minutes: 5 });
    open();
    await pass(MINUTE);
    world.endsAt += 10 * MINUTE;
    await pass(16_000);
    expect(world.state).toMatchObject({ added: 10, endsAt: world.endsAt });
    await pass(5 * MINUTE);
    expect(world.state.phase).toBe("writing");
    await pass(10 * MINUTE);
    expect(world.state).toMatchObject({
      phase: "done",
      handedIn: { by: "time" },
    });
  });

  it("goes on in another window, and this one stops", async () => {
    const { world, open } = createWorld();
    const first = open("a");
    open("b");
    first.answer(1, [0]);
    await pass(1_000);
    expect(world.state.phase).toBe("elsewhere");
    expect(world.answers).toEqual({});
    const calls = world.calls;
    first.stop();
    await pass(14_000);
    expect(world.calls).toBe(calls);
    // Both windows share the device, so the answer is not lost.
    expect(world.kept()?.answers).toEqual({ "1": [0] });
  });

  it("reports leaving at once", async () => {
    const { world, open } = createWorld();
    const session = open();
    session.report({ kind: "left" });
    await pass(60);
    expect(world.events).toEqual(["left"]);
  });
});

describe("without internet", () => {
  it("keeps writing, tries again, and says how long it was", async () => {
    const { world, open } = createWorld();
    const session = open();
    world.isOnline = false;
    session.answer(1, [1]);
    await pass(5_000);
    expect(world.state.saving).toBe("offline");
    session.answer(3, "still here");
    await pass(60_000);
    expect(world.kept()?.answers).toEqual({ "1": [1], "3": "still here" });
    // About every eight seconds, not a storm.
    expect(world.calls).toBeLessThan(12);

    world.isOnline = true;
    session.wake();
    await pass(2_000);
    expect(world.answers).toEqual({ "1": [1], "3": "still here" });
    expect(world.state.saving).toBe("saved");
    expect(world.events).toEqual(["offline"]);
  });

  it("goes on after a crash with what was only on the device", async () => {
    const { world, open } = createWorld();
    const session = open();
    world.isOnline = false;
    session.answer(2, "kept");
    await pass(1_000);
    session.stop();
    world.isOnline = true;
    open("after-the-crash");
    expect(world.state.answers).toEqual({ "2": "kept" });
    await pass(200);
    expect(world.answers).toEqual({ "2": "kept" });
  });

  it("sends what was written before the end, when it comes back after it", async () => {
    const { world, open } = createWorld({ minutes: 2 });
    const session = open();
    session.answer(1, [0]);
    await pass(1_000);
    world.isOnline = false;
    const cutAt = Date.now();
    session.answer(2, "in time");
    const written = new Date();
    await pass(3 * MINUTE);
    // The time is over, also here.
    session.answer(3, "too late");
    expect(world.state.answers).not.toHaveProperty("3");
    expect(world.state).toMatchObject({ phase: "over", unsent: 1 });
    expect(world.state.offlineSince).not.toBeNull();
    world.isOnline = true;
    await pass(10_000);
    expect(world.state).toMatchObject({
      phase: "done",
      late: 1,
      handedIn: { by: "time", answered: 1 },
    });
    expect(world.late?.answers).toEqual({
      "2": { given: "in time", writtenAt: written },
    });
    const since = world.late!.offlineSince!.getTime();
    // Noticed with the first save that failed.
    expect(since - cutAt).toBeLessThan(2_000);
    expect(world.kept()).toBeNull();
  });
});

describe("the end", () => {
  it("notes that another page was opened, with what was just written", async () => {
    const { world, open } = createWorld();
    const session = open();
    session.answer(1, [0]);
    session.leave();
    await vi.advanceTimersByTimeAsync(100);
    expect(world.answers).toEqual({ 1: [0] });
    expect(world.events).toEqual(["left"]);
    const { calls } = world;
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    expect(world.calls).toBe(calls);
  });

  it("sends late answers again until they arrive", async () => {
    const { world, open } = createWorld({ minutes: 1 });
    const session = open();
    world.isOnline = false;
    session.answer(2, [1]);
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    expect(world.state).toMatchObject({ phase: "over", unsent: 1 });

    // Only the first answer of the server comes through.
    world.isOnline = true;
    world.failsLate = true;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(world.state).toMatchObject({ phase: "done", saving: "offline" });
    expect(world.kept()).not.toBeNull();

    world.failsLate = false;
    await vi.advanceTimersByTimeAsync(6_000);
    expect(world.state).toMatchObject({ late: 1, saving: "saved", unsent: 0 });
    expect(world.kept()).toBeNull();
  });

  it("hands in with the last answer, and nothing is late", async () => {
    const { world, open } = createWorld();
    const session = open();
    session.answer(1, [1]);
    void session.handIn();
    await pass(200);
    expect(world.state).toMatchObject({
      phase: "done",
      late: 0,
      handedIn: { by: "student", answered: 1 },
    });
    expect(world.late).toBeNull();
    const calls = world.calls;
    await pass(MINUTE);
    expect(world.calls).toBe(calls);
  });

  it("hands in by itself when the time is over", async () => {
    const { world, open } = createWorld({ minutes: 1 });
    const session = open();
    await pass(MINUTE - 100);
    session.answer(1, [2]);
    await pass(200);
    expect(world.state).toMatchObject({
      phase: "done",
      late: 0,
      handedIn: { by: "time", answered: 1 },
    });
  });

  it("does not hand in twice when a save is on its way", async () => {
    const { world, open } = createWorld();
    const session = open();
    session.answer(1, [1]);
    await pass(720);
    session.answer(2, "x");
    void session.handIn();
    void session.handIn();
    await pass(500);
    expect(world.answers).toEqual({ "1": [1], "2": "x" });
    expect(world.state.phase).toBe("done");
  });

  it("waits for the internet to hand in, unless one goes on writing", async () => {
    const { world, open } = createWorld();
    const session = open();
    world.isOnline = false;
    void session.handIn();
    await pass(5_000);
    expect(world.state).toMatchObject({ phase: "writing", isHandingIn: true });
    session.answer(1, [0]);
    expect(world.state.isHandingIn).toBe(false);
    world.isOnline = true;
    session.wake();
    await pass(1_000);
    expect(world.state.phase).toBe("writing");
    expect(world.answers).toEqual({ "1": [0] });
  });

  it("says what was not taken when the answer to a hand-in got lost", async () => {
    const { world, open } = createWorld();
    const session = open();
    session.answer(1, [1]);
    await pass(1_000);
    world.losesAnswer = true;
    session.answer(2, "in time");
    void session.handIn();
    await pass(100);
    expect(world.state).toMatchObject({ phase: "writing", saving: "offline" });

    // The student gives up on it and writes on.
    session.answer(3, "too late");
    await pass(10_000);
    expect(world.answers).toEqual({ "1": [1], "2": "in time" });
    expect(world.state).toMatchObject({
      phase: "done",
      dropped: 1,
      handedIn: { by: "student" },
    });
    expect(world.late).toBeNull();

    // Let back in, the answer is still there.
    world.handedIn = null;
    open("b");
    await pass(1_000);
    expect(world.answers).toMatchObject({ "3": "too late" });
    expect(world.kept()).toBeNull();
  });

  it("goes on when there is more time than the page knew", async () => {
    const { world, open } = createWorld({ minutes: 1 });
    const session = open();
    await pass(50_000);
    world.endsAt += 10 * MINUTE;
    await pass(9_900);
    session.answer(1, [1]);
    await pass(400);
    expect(world.state).toMatchObject({ phase: "writing", added: 10 });
    expect(world.handedIn).toBeNull();
    session.answer(2, [2]);
    await pass(1_000);
    expect(world.answers).toEqual({ "1": [1], "2": [2] });
    expect(world.handedIn).toBeNull();
  });

  it("follows the server and not the clock of the device", async () => {
    const { world, open } = createWorld({ minutes: 1 });
    open();
    await pass(30_000);
    world.endsAt -= 20_000;
    await pass(16_000);
    expect(world.state.phase).toBe("done");
  });
});
