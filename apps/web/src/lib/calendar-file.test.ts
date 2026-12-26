import { describe, expect, it } from "vitest";

import { calendarDataUrl, calendarFile } from "./calendar-file";

const now = new Date("2026-12-17T10:00:00Z");
const linesOf = (text: string) => text.replaceAll("\r\n ", "").split("\r\n");

describe("the calendar file", () => {
  it("holds a class with its start and end", () => {
    const text = calendarFile(
      [
        {
          id: "class-1@tutly",
          title: "Class 52; Loops, part 2",
          start: new Date("2026-12-17T12:30:00Z"),
          end: new Date("2026-12-17T13:30:00Z"),
          url: "https://tutly.test/courses/class?id=1",
        },
      ],
      now,
    );
    expect(linesOf(text)).toEqual([
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Tutly//Schedule//EN",
      "CALSCALE:GREGORIAN",
      "BEGIN:VEVENT",
      "UID:class-1@tutly",
      "DTSTAMP:20261217T100000Z",
      "DTSTART:20261217T123000Z",
      "DTEND:20261217T133000Z",
      "SUMMARY:Class 52\\; Loops\\, part 2",
      "URL:https://tutly.test/courses/class?id=1",
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ]);
  });

  it("ends whole days on the day after the last one", () => {
    const lines = linesOf(
      calendarFile([
        {
          id: "h",
          title: "Break",
          start: new Date("2026-12-31T00:00:00+05:30"),
          end: new Date("2027-01-01T00:00:00+05:30"),
          wholeDays: true,
        },
      ]),
    );
    expect(lines).toContain("DTSTART;VALUE=DATE:20261231");
    expect(lines).toContain("DTEND;VALUE=DATE:20270102");
  });

  it("cuts long lines by bytes and keeps every letter", () => {
    const title = "పరీక్ష ".repeat(30).trim();
    const text = calendarFile([{ id: "x", title, start: now, end: null }]);
    const size = (line: string) => new TextEncoder().encode(line).length;
    expect(Math.max(...text.split("\r\n").map(size))).toBeLessThanOrEqual(75);
    expect(linesOf(text)).toContain(`SUMMARY:${title}`);
  });

  it("becomes a link that keeps other scripts", () => {
    const title = "సెలవు";
    const url = calendarDataUrl([{ id: "x", title, start: now, end: null }]);
    const bytes = Uint8Array.from(atob(url.split(",")[1] ?? ""), (letter) =>
      letter.charCodeAt(0),
    );
    expect(new TextDecoder().decode(bytes)).toContain(`SUMMARY:${title}`);
  });
});
