import { describe, expect, it } from "vitest";

import {
  beforeRelease,
  changeWords,
  markChoices,
  partPoints,
  shortName,
  unreadIn,
  type Results,
} from "./results";

const questions = [
  { item: "a", part: 0 },
  { item: "b", part: 0 },
  { item: "c", part: 1 },
];

describe("the table of marks", () => {
  it("adds up each part, and leaves out what was not asked", () => {
    const row = { points: { a: 50, b: null } };
    expect(partPoints(row, questions, 0)).toBe(50);
    expect(partPoints(row, questions, 1)).toBeNull();
    expect(unreadIn([row, { points: { a: 0 } }], "b")).toBe(1);
  });

  it("finds a short name for a column", () => {
    expect(shortName("Short questions", 0)).toBe("Short");
    expect(shortName("SQL", 1)).toBe("SQL");
    expect(shortName(null, 2)).toBe("Part 3");
  });
});

it("offers marks that people give", () => {
  expect(markChoices(50)).toEqual([0, 25, 50]);
  expect(markChoices(100)).toEqual([0, 50, 100]);
  expect(markChoices(200)).toEqual([0, 100, 200]);
  expect(markChoices(500)).toEqual([0, 100, 200, 300, 400, 500]);
  expect(markChoices(1000)).toEqual([0, 200, 400, 600, 800, 1000]);
  for (const points of [25, 75, 150, 800, 1500, 10_000])
    expect(markChoices(points).length).toBeLessThanOrEqual(9);
});

it("says what counting again would change", () => {
  expect(
    changeWords({
      students: 435,
      groups: [
        { by: 50, students: 274 },
        { by: -50, students: 161 },
      ],
    }),
  ).toBe("274 students get half a mark more, 161 half a mark less.");
  expect(changeWords({ students: 0, groups: [] })).toBe("No marks change.");
});

describe("before the marks are released", () => {
  const now = new Date("2026-12-28T12:00:00Z");
  const results = (more: Partial<Results>) =>
    ({ writing: 0, unread: 0, late: 0, closesAt: now, ...more }) as Results;

  it("names everything that is open", () => {
    expect(beforeRelease(results({}), now)).toBeNull();
    expect(beforeRelease(results({ unread: 52, late: 1 }), now)).toBe(
      "52 answers are read and the late answers of 1 student are decided",
    );
    expect(
      beforeRelease(
        results({ writing: 3, closesAt: new Date(now.getTime() + 1) }),
        now,
      ),
    ).toBe("the test is closed");
  });
});
