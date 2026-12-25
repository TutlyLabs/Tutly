import { describe, expect, it } from "vitest";

import { unsentReport } from "./unsent-report";

const report = { positionSec: 90, playedSec: 30, seen: [] };

function memory() {
  const items = new Map<string, string>();
  return () => ({
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  });
}

describe("unsentReport", () => {
  const saved = (positionSec: number, at: number) => ({
    positionSec,
    updatedAt: new Date(at),
  });

  it("comes back only while the server knows less", () => {
    const unsent = unsentReport("me", "video", "link", memory());
    expect(unsent.missedBy(null)).toBeNull();
    unsent.keep(report, 1000);
    expect(unsent.missedBy(null)).toEqual(report);
    expect(unsent.missedBy(saved(60, 999))).toEqual(report);
    expect(unsent.missedBy(saved(0, 5000))).toEqual(report);
    unsent.drop();
    expect(unsent.missedBy(null)).toBeNull();
  });

  it.each([
    ["has had a report since", saved(60, 1000)],
    ["has this very place, whatever the clocks say", saved(90, 10)],
  ])("is cleared away when the server %s", (_, last) => {
    const unsent = unsentReport("me", "video", "link", memory());
    unsent.keep(report, 1000);
    expect(unsent.missedBy(last)).toBeNull();
    expect(unsent.missedBy(null)).toBeNull();
  });

  it("belongs to one recording", () => {
    const store = memory();
    unsentReport("me", "video", "old", store).keep(report);
    const unsent = unsentReport("me", "video", "new", store);
    expect(unsent.missedBy(saved(0, 1))).toBeNull();
  });

  it("stays with the person who watched", () => {
    const store = memory();
    unsentReport("me", "video", "link", store).keep(report);
    expect(
      unsentReport("you", "video", "link", store).missedBy(null),
    ).toBeNull();
  });

  it("does without storage", () => {
    const unsent = unsentReport("me", "video", "link", () => {
      throw new Error("blocked");
    });
    unsent.keep(report);
    unsent.drop();
    expect(unsent.missedBy(null)).toBeNull();
  });
});
