import { describe, expect, it } from "vitest";

import type { Repeat } from "./index";
import { firstDay, nextDay, repeatLabel } from "./index";

const daily: Repeat = { every: "day", step: 1 };
const week = (step: number, ...weekdays: number[]): Repeat => ({
  every: "week",
  step,
  weekdays,
});
const month = (monthDay: number, step = 1): Repeat => ({
  every: "month",
  step,
  monthDay,
});

describe("the next day of a series", () => {
  const cases: [Repeat, string, string, string][] = [
    [daily, "2026-12-26", "2026-12-26", "2026-12-27"],
    // Four days late: one todo waits, not four.
    [daily, "2026-12-22", "2026-12-26", "2026-12-27"],
    // Done a day early.
    [daily, "2026-12-27", "2026-12-26", "2026-12-28"],
    [{ every: "day", step: 3 }, "2026-12-20", "2026-12-26", "2026-12-29"],
    [week(1, 1, 3, 5), "2026-12-28", "2026-12-28", "2026-12-30"],
    [week(1, 1), "2026-12-28", "2026-12-28", "2027-01-04"],
    [week(2, 1, 5), "2026-12-28", "2027-01-01", "2027-01-11"],
    [week(1), "2026-12-26", "2026-12-26", "2027-01-02"],
    [month(31), "2027-01-31", "2027-01-31", "2027-02-28"],
    [month(31), "2027-02-28", "2027-02-28", "2027-03-31"],
    [month(5, 2), "2026-12-05", "2026-12-26", "2027-02-05"],
  ];

  it("follows the calendar", () => {
    for (const [repeat, start, after, expected] of cases)
      expect(nextDay(repeat, start, after), JSON.stringify(repeat)).toBe(
        expected,
      );
  });

  it("stops after its last day", () => {
    const short = { ...daily, until: "2026-12-27" };
    expect(nextDay(short, "2026-12-26", "2026-12-26")).toBe("2026-12-27");
    expect(nextDay(short, "2026-12-27", "2026-12-27")).toBeNull();
  });
});

it("starts on the first day that fits", () => {
  expect(firstDay(daily, "2026-12-26")).toBe("2026-12-26");
  expect(firstDay(week(1, 1), "2026-12-26")).toBe("2026-12-28");
  expect(firstDay(week(1, 6), "2026-12-26")).toBe("2026-12-26");
  expect(firstDay(month(5), "2026-12-26")).toBe("2027-01-05");
  expect(firstDay(month(31), "2027-02-10")).toBe("2027-02-28");
});

it("says how often in plain words", () => {
  const cases: [Repeat, string][] = [
    [daily, "Every day"],
    [{ every: "day", step: 2 }, "Every 2 days"],
    [week(1, 1), "Every Monday"],
    [week(1, 1, 3, 5), "Every Mon, Wed and Fri"],
    [week(1, 1, 2, 3, 4, 5), "Monday to Friday"],
    [week(1, 6, 7), "Every weekend"],
    [week(2, 1, 4), "Every 2 weeks on Mon and Thu"],
    [week(1), "Every week"],
    [month(5), "Every month on day 5"],
    [{ every: "month", step: 3 }, "Every 3 months"],
  ];
  for (const [repeat, label] of cases) expect(repeatLabel(repeat)).toBe(label);
});
