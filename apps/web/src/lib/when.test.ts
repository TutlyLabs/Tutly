import { describe, expect, it } from "vitest";

import {
  dayName,
  dayParts,
  daySpan,
  dueDay,
  dueWords,
  fullDate,
  timeOfDay,
} from "./when";

// Thursday 17 December 2026, 7:30 pm in India
const now = new Date("2026-12-17T14:00:00Z");
const at = (iso: string) => new Date(iso);

describe("dayName", () => {
  it.each([
    ["2026-12-17T18:00:00Z", "today"],
    ["2026-12-17T18:31:00Z", "tomorrow"],
    ["2026-12-16T18:00:00Z", "yesterday"],
    ["2026-12-15T06:00:00Z", "Tuesday"],
    ["2026-12-20T18:29:00Z", "Sunday"],
    ["2026-12-10T06:00:00Z", "10 December"],
    ["2027-01-04T06:00:00Z", "4 January 2027"],
  ])("%s is %s", (iso, words) => {
    expect(dayName(at(iso), now)).toBe(words);
  });
});

describe("daySpan", () => {
  it.each([
    ["2026-12-25", "2026-12-25", "25 December"],
    ["2026-12-14", "2026-12-16", "14 to 16 December"],
    ["2026-11-30", "2026-12-02", "30 November to 2 December"],
    ["2026-12-30", "2027-01-02", "30 December to 2 January 2027"],
  ])("%s until %s is %s", (first, last, words) => {
    expect(daySpan(at(first), at(last), now)).toBe(words);
  });
});

describe("dayParts", () => {
  it.each([
    ["2026-12-17T18:00:00Z", ["17", "today", "Thursday", true]],
    ["2026-12-16T18:00:00Z", ["16", "yesterday", "Wednesday", false]],
    ["2026-12-12T06:00:00Z", ["12", "Saturday", "December", false]],
  ])("%s", (iso, [number, name, detail, isToday]) => {
    expect(dayParts(at(iso as string), now)).toEqual({
      number,
      name,
      detail,
      isToday,
    });
  });
});

it("writes the full date", () => {
  expect(fullDate(at("2026-12-15T19:00:00Z"))).toBe("Wednesday, 16 December");
});

it("writes the time in India", () => {
  expect(timeOfDay(at("2026-12-20T18:29:00Z"))).toBe("11:59 pm");
  expect(timeOfDay(at("2026-12-20T03:30:00Z"))).toBe("9:00 am");
});

describe("dueWords", () => {
  it.each([
    ["2026-12-18T12:30:00Z", ["Tomorrow", "6:00 pm", true]],
    ["2026-12-20T18:29:00Z", ["Sunday", "11:59 pm", false]],
    ["2026-12-14T12:30:00Z", ["Was due Monday", "3 days late", true]],
    ["2026-12-16T12:30:00Z", ["Was due yesterday", "1 day late", true]],
    ["2026-12-17T12:30:00Z", ["Was due today", "at 6:00 pm", true]],
  ])("%s", (iso, [day, detail, urgent]) => {
    expect(dueWords(at(iso as string), now)).toEqual({ day, detail, urgent });
  });
});

describe("dueDay", () => {
  it.each([
    ["2026-12-17T18:00:00Z", "Due today"],
    ["2026-12-20T18:29:00Z", "Due Sunday"],
    ["2026-12-17T12:30:00Z", "Was due today"],
    ["2026-12-14T12:30:00Z", "Was due Monday"],
  ])("%s is %s", (iso, words) => {
    expect(dueDay(at(iso), now)).toBe(words);
  });
});
