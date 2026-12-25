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
  it("comes back only while the server knows less", () => {
    const unsent = unsentReport("me", "video", memory());
    expect(unsent.newerThan(null)).toBeNull();
    unsent.keep(report, 1000);
    expect(unsent.newerThan(null)).toEqual(report);
    expect(unsent.newerThan(new Date(999))).toEqual(report);
    expect(unsent.newerThan(new Date(1000))).toBeNull();
    unsent.drop();
    expect(unsent.newerThan(null)).toBeNull();
  });

  it("stays with the person who watched", () => {
    const store = memory();
    unsentReport("me", "video", store).keep(report);
    expect(unsentReport("you", "video", store).newerThan(null)).toBeNull();
  });

  it("does without storage", () => {
    const unsent = unsentReport("me", "video", () => {
      throw new Error("blocked");
    });
    unsent.keep(report);
    unsent.drop();
    expect(unsent.newerThan(null)).toBeNull();
  });
});
