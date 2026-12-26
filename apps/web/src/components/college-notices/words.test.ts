import { describe, expect, it } from "vitest";

import {
  choicesOf,
  readersWords,
  sentAt,
  toReaders,
  withChoice,
} from "./words";

const COURSES = [
  { id: "n1", title: "Nursing, year 1" },
  { id: "n2", title: "Nursing, year 2" },
];
const [everybody, students, , , year1, year2] = choicesOf(COURSES);

describe("who reads a notice", () => {
  it("adds courses and roles, and everybody takes the place of all", () => {
    const some = withChoice(withChoice([], year1!), students!);
    expect(toReaders(some)).toEqual({ roles: ["STUDENT"], courseIds: ["n1"] });
    const all = withChoice(some, everybody!);
    expect(all).toEqual([everybody]);
    expect(withChoice(all, year2!)).toEqual([year2]);
  });

  it("says it in words, also for a course that has ended", () => {
    expect(readersWords(toReaders([everybody!]), COURSES)).toBe("Everybody");
    expect(readersWords(toReaders([students!, year1!]), COURSES)).toBe(
      "All students and Nursing, year 1",
    );
    expect(
      readersWords({ roles: [], courseIds: ["n2", "gone"] }, COURSES),
    ).toBe("Nursing, year 2 and a course that is over");
  });
});

it("says the time only while it is near", () => {
  const now = new Date("2026-12-26T12:00:00+05:30");
  const at = (day: number) => new Date(`2026-12-${day}T11:20:00+05:30`);
  expect(sentAt(at(26), now)).toBe("Today, 11:20 am");
  expect(sentAt(at(25), now)).toBe("Yesterday, 11:20 am");
  expect(sentAt(at(18), now)).toBe("18 December");
});
