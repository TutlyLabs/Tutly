import { describe, expect, it } from "vitest";

import {
  addDays,
  classDayOf,
  dayKeyOf,
  daysBetween,
  daysOfWeek,
  endOfWeek,
  isDayKey,
  startOfDay,
  weekKeyOf,
  weekKeyOfDay,
} from "./index";

const at = (iso: string) => new Date(iso);

describe("days", () => {
  it("changes at midnight in India, not in UTC", () => {
    expect(dayKeyOf(at("2026-12-26T18:29:59.999Z"))).toBe("2026-12-26");
    expect(dayKeyOf(at("2026-12-26T18:30:00.000Z"))).toBe("2026-12-27");
    expect(startOfDay("2026-12-27")).toEqual(at("2026-12-26T18:30:00.000Z"));
  });

  it("crosses months, years and leap days", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(daysBetween("2026-12-20", "2027-01-03")).toBe(14);
  });

  it("accepts only real days", () => {
    expect(isDayKey("2028-02-29")).toBe(true);
    for (const value of ["2027-02-29", "2027-13-01", "2027-1-1", "", "today"]) {
      expect(isDayKey(value), value).toBe(false);
    }
  });

  it("dates a class by its start, or by when it was added", () => {
    const createdAt = at("2026-12-01T00:00:00Z");
    const startTime = at("2026-12-04T19:00:00Z");
    expect(classDayOf({ startTime, createdAt })).toBe("2026-12-05");
    expect(classDayOf({ startTime: null, createdAt })).toBe("2026-12-01");
  });
});

describe("weeks", () => {
  it("run from Monday 00:00 to Sunday 23:59 in India", () => {
    expect(weekKeyOf(at("2026-12-20T18:29:59.999Z"))).toBe("2026-12-14");
    expect(weekKeyOf(at("2026-12-20T18:30:00.000Z"))).toBe("2026-12-21");
    expect(endOfWeek("2026-12-21")).toEqual(at("2026-12-27T18:30:00.000Z"));
  });

  it("give all seven days the same key", () => {
    const week = daysOfWeek("2026-12-28");
    expect(week[0]).toBe("2026-12-28");
    expect(week[6]).toBe("2027-01-03");
    expect(new Set(week.map(weekKeyOfDay))).toEqual(new Set(["2026-12-28"]));
  });
});
