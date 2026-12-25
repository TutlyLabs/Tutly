import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createAutosave } from "./autosave";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const setup = () => {
  const save = vi.fn<(value: string) => Promise<unknown>>();
  save.mockResolvedValue(undefined);
  return { save, notes: createAutosave(save, 1000) };
};

it("saves only the last of several quick changes", async () => {
  const { save, notes } = setup();
  notes.change("a");
  await vi.advanceTimersByTimeAsync(900);
  notes.change("ab");
  await vi.advanceTimersByTimeAsync(1000);
  expect(save.mock.calls).toEqual([["ab"]]);
});

it("saves at once when the page goes away, and only once", async () => {
  const { save, notes } = setup();
  notes.change("last words");
  await notes.flush();
  await vi.advanceTimersByTimeAsync(5000);
  expect(save.mock.calls).toEqual([["last words"]]);
});

it("does nothing without a change", async () => {
  const { save, notes } = setup();
  await notes.flush();
  expect(save).not.toHaveBeenCalled();
});

it("never runs two saves at once, so an old text cannot win", async () => {
  const { save, notes } = setup();
  let finish: (value?: unknown) => void = () => undefined;
  save.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  notes.change("first");
  await vi.advanceTimersByTimeAsync(1000);
  notes.change("second");
  await vi.advanceTimersByTimeAsync(3000);
  expect(save.mock.calls).toEqual([["first"]]);
  finish();
  await vi.advanceTimersByTimeAsync(1000);
  expect(save.mock.calls).toEqual([["first"], ["second"]]);
});

it("keeps a text that could not be saved for the next try", async () => {
  const { save, notes } = setup();
  save.mockRejectedValueOnce(new Error("offline"));
  notes.change("important");
  await vi.advanceTimersByTimeAsync(1000);
  await notes.flush();
  expect(save.mock.calls).toEqual([["important"], ["important"]]);
});
