import { describe, expect, it } from "vitest";

import { readLine } from "@tutly/utils/planner";

import { marksOf } from "./use-line";
import {
  clockWords,
  dayWords,
  dueWords,
  minuteWords,
  momentWords,
} from "./words";

/** Thursday 24 December 2026, 18:12 in India. */
const NOW = new Date("2026-12-24T18:12:00+05:30");

describe("the words of a plan", () => {
  it("name days the way people do", () => {
    expect(dayWords("2026-12-24", NOW)).toBe("Today");
    expect(dayWords("2026-12-25", NOW)).toBe("Tomorrow");
    expect(dayWords("2026-12-28", NOW)).toBe("Monday");
    expect(dayWords("2027-01-14", NOW)).toBe("14 January 2027");
  });

  it("say when something is due, by the hour if there is one", () => {
    expect(dueWords("2026-12-28T10:00", NOW)).toBe("Due Monday, 10:00 am");
    expect(dueWords("2026-12-24", NOW)).toBe("Due today");
    expect(dueWords("2026-12-24T18:00", NOW)).toBe("Was due today, 6:00 pm");
    expect(dueWords("2026-12-23", NOW)).toBe("Was due yesterday");
  });

  it("say what a line will become", () => {
    const words = (text: string) => momentWords(readLine(text, NOW), NOW);
    expect(words("Library books saturday 11am")).toBe(
      "Saturday, 26 December, 11:00 am",
    );
    expect(words("Record by monday 10am")).toBe("Due Monday, 10:00 am");
    expect(words("Call home 9pm")).toBe("Today, 9:00 pm");
    expect(words("Fix the cycle")).toBe("Later, no day yet");
  });

  it("read clocks and lengths", () => {
    expect(clockWords("00:05")).toBe("12:05 am");
    expect(clockWords("12:00")).toBe("12:00 pm");
    expect([25, 60, 90].map(minuteWords)).toEqual([
      "25 min",
      "1 h",
      "1 h 30 min",
    ]);
  });
});

it("marks words that belong together once", () => {
  const marks = (text: string) =>
    marksOf(text, readLine(text, NOW).found).map(({ start, end }) =>
      text.slice(start, end),
    );
  expect(marks("Books saturday 11am")).toEqual(["saturday 11am"]);
  expect(marks("On friday the record 5pm")).toEqual(["On friday", "5pm"]);
  expect(marks("Read chapter 14")).toEqual([]);
});
