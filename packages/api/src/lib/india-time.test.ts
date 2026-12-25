import { describe, expect, it } from "vitest";

import { parseDueDate, parseIndiaTime } from "./india-time";

const SIX_PM = new Date("2026-12-16T12:30:00.000Z");

describe("parseIndiaTime", () => {
  it.each(["2026-12-16T18:00", "2026-12-16T18:00:00", "2026-12-16T18:00:00.0"])(
    "reads %s as India time",
    (value) => {
      expect(parseIndiaTime(value)).toEqual(SIX_PM);
    },
  );

  it.each([
    "2026-12-16T12:30:00.000Z",
    "2026-12-16T18:00:00+05:30",
    "2026-12-16T07:30:00-0500",
  ])("keeps the moment of %s", (value) => {
    expect(parseIndiaTime(value)).toEqual(SIX_PM);
  });

  it("leaves days alone", () => {
    expect(parseIndiaTime("2026-12-16")).toEqual(new Date("2026-12-16"));
  });
});

describe("parseDueDate", () => {
  it("ends a plain day at midnight in India, not at 5:30 in the morning", () => {
    const due = parseDueDate(new Date("2026-12-30"));
    expect(due).toEqual(new Date("2026-12-30T18:29:59.000Z"));
    expect(due.toLocaleString("en-GB", { timeZone: "Asia/Kolkata" })).toBe(
      "30/12/2026, 23:59:59",
    );
  });

  it("keeps a date that has a time", () => {
    const due = new Date("2026-12-30T12:00:00.000Z");
    expect(parseDueDate(due)).toBe(due);
  });
});
