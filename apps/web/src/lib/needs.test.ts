import { describe, expect, it } from "vitest";

import { reasonDetail, reasonLabel, type NeedReason } from "./needs";

const now = new Date("2026-12-17T14:00:00Z");
const missed = { kind: "MISSED" as const, inARow: 3, attended: 7, held: 10 };
const work = { id: "1", title: "Assignment 4", topic: null };

describe("why somebody needs a mentor", () => {
  it.each<[NeedReason, string, string | null]>([
    [
      { ...missed, lastThere: new Date("2026-12-10T06:00:00Z") },
      "Missed 3 in a row",
      "Was there every time before",
    ],
    [
      { ...missed, attended: 2, lastThere: new Date("2026-12-02T06:00:00Z") },
      "Missed 3 in a row",
      "Last there on 2 December",
    ],
    [
      { ...missed, attended: 2, lastThere: new Date("2026-12-15T06:00:00Z") },
      "Missed 3 in a row",
      "Last there Tuesday",
    ],
    [
      { ...missed, attended: 0, inARow: 10, lastThere: null },
      "Missed 10 in a row",
      "Was never there",
    ],
    [{ kind: "NOTHING_HANDED_IN" }, "Nothing handed in", null],
    [
      { kind: "STOPPED", lastWork: "Closures" },
      "Stopped handing in",
      "Nothing since Closures",
    ],
    [
      { kind: "STUCK", work, test: "adds two", times: 6 },
      "Same test failed 6 times",
      "Assignment 4, “adds two”",
    ],
    [
      { kind: "LEFT_EARLY", minutes: [20, 24] },
      "Left early twice",
      "Stayed 20 and 24 minutes",
    ],
    [
      { kind: "LEFT_EARLY", minutes: [5, 20, 24] },
      "Left early 3 times",
      "Stayed 5, 20 and 24 minutes",
    ],
  ])("%o", (reason, label, detail) => {
    expect(reasonLabel(reason)).toBe(label);
    expect(reasonDetail(reason, now)).toBe(detail);
  });
});
