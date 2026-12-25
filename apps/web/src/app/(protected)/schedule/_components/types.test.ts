import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Event } from "./types";
import { isOnDay, toLocalEvent } from "./types";

const timeZone = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "Asia/Kolkata";
});
afterAll(() => {
  if (timeZone === undefined) delete process.env.TZ;
  else process.env.TZ = timeZone;
});

const event = (type: string, start: string, end = start): Event => ({
  type,
  name: type,
  description: "",
  startDate: new Date(start),
  endDate: new Date(end),
  allDay: type !== "Class",
  link: "",
});

/** The days of August 2026 on which the event is shown in India. */
const daysOf = (raw: Event) =>
  Array.from({ length: 31 }, (_, index) => index + 1).filter((day) =>
    isOnDay(toLocalEvent(raw), new Date(2026, 7, day)),
  );

describe("the calendar in India", () => {
  it.each([
    ["at 23:50", "2026-08-12T18:20:00Z", "2026-08-12T19:20:00Z", 12],
    ["at 00:10", "2026-08-12T18:40:00Z", "2026-08-12T19:40:00Z", 13],
  ])("shows a class %s on the day it starts", (_, start, end, day) => {
    const local = toLocalEvent(event("Class", start, end));
    expect(daysOf(local)).toEqual([day]);
    // The time next to it names the same day.
    expect(local.startDate.getDate()).toBe(day);
    expect(local.description).toContain(new Date(start).toLocaleString());
  });

  it.each([
    ["early in the morning", "2026-08-06T23:30:00Z", 7],
    ["late in the evening", "2026-08-07T18:29:00Z", 7],
    ["just after midnight", "2026-08-07T18:31:00Z", 8],
  ])("shows an assignment added %s on one day", (_, createdAt, day) => {
    expect(daysOf(event("Assignment", createdAt))).toEqual([day]);
  });

  it("shows a holiday on the days that were picked", () => {
    const midnight = (day: number) => new Date(2026, 7, day).toISOString();
    expect(daysOf(event("Holiday", midnight(19)))).toEqual([19]);
    expect(daysOf(event("Holiday", midnight(19), midnight(21)))).toEqual([
      19, 20, 21,
    ]);
  });
});
