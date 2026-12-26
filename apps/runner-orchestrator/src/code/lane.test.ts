import { describe, expect, it, vi } from "vitest";

import type { CodeResult, CodeRun } from "@tutly/utils/code-run";

import { createLane } from "./lane.js";

const RESULT: CodeResult = { status: "DONE", results: [] };

const runOf = (name: string): CodeRun => ({
  language: "python",
  files: { "main.py": name },
  tests: [],
  limits: { timeMs: 1000, memoryMb: 128, outputKb: 16 },
});

/** A lane in which nothing ends before `next` is called. */
function slowLane() {
  const started: string[] = [];
  const ends: (() => void)[] = [];
  const work = (name: string) => {
    started.push(name);
    return new Promise<void>((resolve) => ends.push(resolve));
  };
  const lane = createLane({
    handIn: work,
    run: (run) => work(run.files["main.py"] as string).then(() => RESULT),
  });
  return {
    lane,
    started,
    async next() {
      const count = started.length;
      ends.shift()?.();
      await vi.waitFor(() => expect(started.length).toBeGreaterThan(count));
    },
    async last() {
      ends.shift()?.();
      await vi.waitFor(() => expect(lane.snapshot().codeRunning).toBe(0));
    },
  };
}

describe("createLane", () => {
  it("runs one at a time, hand-ins first, and lets a try in between", async () => {
    const { lane, started, next, last } = slowLane();
    lane.addHandIn("h1");
    const first = lane.addTry(runOf("a"), "asha");
    const second = lane.addTry(runOf("b"), "ravi");
    for (const id of ["h2", "h3", "h4", "h5"]) lane.addHandIn(id);
    expect(started).toEqual(["h1"]);

    const [a, b] = [
      await lane.read(first, "asha"),
      await lane.read(second, "ravi"),
    ];
    for (let i = 0; i < 6; i++) await next();
    await last();
    expect(started).toEqual(["h1", "h2", "h3", "a", "h4", "h5", "b"]);
    expect(a).toEqual({ state: "WAITING", ahead: started.indexOf("a") });
    expect(b).toEqual({ state: "WAITING", ahead: started.indexOf("b") });
  });

  it("waits for the result and gives it to nobody else", async () => {
    const { lane, last } = slowLane();
    const id = lane.addTry(runOf("a"), "asha");
    expect(await lane.read(id, "asha")).toEqual({ state: "RUNNING" });
    expect(await lane.read(id, "ravi")).toBeNull();
    const answer = lane.read(id, "asha", 5_000);
    await last();
    expect(await answer).toEqual({ state: "DONE", result: RESULT });
  });

  it("keeps only the newest waiting try of a person", async () => {
    const { lane, started, next, last } = slowLane();
    lane.addTry(runOf("a"), "asha");
    const old = lane.addTry(runOf("b"), "asha");
    const waiting = lane.read(old, "asha", 5_000);
    const other = lane.addTry(runOf("c"), "ravi");
    const newest = lane.addTry(runOf("d"), "asha");
    expect(await waiting).toBeNull();
    expect(await lane.read(other, "ravi")).toMatchObject({ ahead: 1 });
    expect(await lane.read(newest, "asha")).toMatchObject({ ahead: 2 });
    await next();
    await next();
    await last();
    expect(started).toEqual(["a", "c", "d"]);
  });

  it("goes on after a failure and does not take a hand-in twice", async () => {
    const handIn = vi.fn(() => Promise.reject(new Error("no container")));
    const run = vi.fn(() => Promise.reject(new Error("no container")));
    const lane = createLane({ handIn, run });
    lane.addHandIn("h1");
    lane.addHandIn("h1");
    const id = lane.addTry(runOf("a"), "asha");
    expect(await lane.read(id, "asha", 5_000)).toEqual({
      state: "DONE",
      result: { status: "RUNNER_ERROR", results: [] },
    });
    expect(handIn).toHaveBeenCalledTimes(1);
  });

  it("starts nothing new once it stops", async () => {
    const { lane, started, last } = slowLane();
    lane.addHandIn("h1");
    lane.addHandIn("h2");
    const stopped = lane.stop(1);
    await last();
    await stopped;
    expect(started).toEqual(["h1"]);
    expect(lane.isTracked("h2")).toBe(true);
  });
});
