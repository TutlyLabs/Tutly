import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { followImport } from "./follow-import";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const offline = () => Promise.reject(new Error("Failed to fetch"));
const running = (done: number) =>
  Promise.resolve({ state: "running" as const, progress: { done, total: 20 } });
const completed = {
  state: "completed" as const,
  result: { imported: 20, failed: [] },
};

it("carries on after a few lost requests", async () => {
  const ask = vi.fn(() => Promise.resolve(completed as never));
  ask.mockImplementationOnce(() => running(10) as never);
  for (let i = 0; i < 15; i++) ask.mockImplementationOnce(offline);
  ask.mockImplementationOnce(() => running(20) as never);
  for (let i = 0; i < 15; i++) ask.mockImplementationOnce(offline);
  const onProgress = vi.fn();

  const outcome = followImport(ask, onProgress);
  await vi.advanceTimersByTimeAsync(60_000);

  expect(await outcome).toEqual(completed);
  expect(onProgress.mock.calls).toEqual([
    [{ done: 10, total: 20 }],
    [{ done: 20, total: 20 }],
  ]);
});

it("gives up after 30 seconds without an answer", async () => {
  let outcome: unknown = "still asking";
  void followImport(offline, vi.fn()).then((result) => (outcome = result));

  await vi.advanceTimersByTimeAsync(29_000);
  expect(outcome).toBe("still asking");
  await vi.advanceTimersByTimeAsync(2_000);
  expect(outcome).toBeNull();
});
