import { describe, expect, it } from "vitest";

import { readTable } from "./read-table";

const HEAD = [
  "Name (Original Name)",
  "User Email",
  "Join Time",
  "Leave Time",
  "Duration (Minutes)",
];
const line = (name: string, from: string, to: string, minutes = "") => [
  name,
  "",
  from,
  to,
  minutes,
];

describe("readTable", () => {
  it("finds the participants below the summary of the meeting", () => {
    const report = readTable([
      ["Meeting ID", "Host Name", "Duration (Minutes)", "Participants"],
      ["812 3456", "Lakshmi", "70", "2"],
      [],
      HEAD,
      line(
        "anaya rao",
        "12/15/2026 06:02:10 PM",
        "12/15/2026 07:00:10 PM",
        "58",
      ),
      line("", "12/15/2026 06:02:10 PM", "12/15/2026 07:00:10 PM", "58"),
      ["24DIT05021", "kabir@home.test", "12/15/2026 05:59:00 PM", "", "61"],
    ]);
    expect(report?.start?.toISOString()).toBe("2026-12-15T12:29:00.000Z");
    expect(report?.lines).toEqual([
      {
        name: "anaya rao",
        email: null,
        minutes: 58,
        from: new Date("2026-12-15T12:32:10Z"),
        to: new Date("2026-12-15T13:30:10Z"),
      },
      {
        name: "24DIT05021",
        email: "kabir@home.test",
        minutes: 61,
        from: new Date("2026-12-15T12:29:00Z"),
        to: null,
      },
    ]);
  });

  it.each([
    ["15/12/2026 18:02:00", "2026-12-15T12:32:00.000Z"],
    ["2026-12-15 18:02", "2026-12-15T12:32:00.000Z"],
    ["12/15/26 6:02 pm", "2026-12-15T12:32:00.000Z"],
    ["12/15/2026 12:05:00 AM", "2026-12-14T18:35:00.000Z"],
  ])("reads the time %s", (stamp, moment) => {
    const report = readTable([HEAD, line("Meera", stamp, "")]);
    expect(report?.start?.toISOString()).toBe(moment);
  });

  it("takes the day first when one of the days cannot be a month", () => {
    const report = readTable([
      HEAD,
      line("Meera", "03/08/2026 18:02:00", ""),
      line("Rohan", "03/08/2026 18:03:00", "13/08/2026 19:00:00"),
    ]);
    expect(report?.start?.toISOString()).toBe("2026-08-03T12:32:00.000Z");
  });

  it("counts the minutes itself when the file does not", () => {
    const report = readTable([
      ["Name", "Join time", "Leave time"],
      ["Meera", "12/15/2026 06:00:00 PM", "12/15/2026 06:41:40 PM"],
    ]);
    expect(report?.lines[0]?.minutes).toBe(42);
  });

  it("knows a list without times, and a file that is something else", () => {
    const list = readTable([
      ["Name", "Duration"],
      ["Meera", "42"],
    ]);
    expect(list).toMatchObject({ start: null, lines: [{ minutes: 42 }] });
    expect(
      readTable([
        ["Roll", "Marks"],
        ["12", "8"],
      ]),
    ).toBeNull();
    expect(readTable([HEAD])).toBeNull();
    expect(readTable([])).toBeNull();
  });
});
