import { describe, expect, it, vi } from "vitest";

vi.mock("@/trpc/react", () => ({ api: {} }));

import { rowsOf } from "./open-names";
import { hasAttendance, toOverview, trendOf } from "./overview";
import { stayOf } from "./stay";

const join = (from: string, to: string) => ({
  ActualName: "Meera",
  JoinTime: `2026-12-15T${from}:00+05:30`,
  LeaveTime: `2026-12-15T${to}:00+05:30`,
});
const byHand = { SetBy: "LAKSHMI", SetAt: "2026-12-16T09:00:00Z" };

describe("stayOf", () => {
  it("goes from the first join to the last leave", () => {
    const data = [join("18:40", "19:01"), join("18:04", "18:30")];
    expect(stayOf({ attended: true, data })).toEqual({
      isByHand: false,
      words: "6:04 pm to 7:01 pm, 2 joins",
    });
  });

  it("does not count what staff said as a join", () => {
    const data = [join("18:05", "18:27"), { ...byHand, Attended: true }];
    expect(stayOf({ attended: true, data })).toEqual({
      isByHand: true,
      words: "6:05 pm to 6:27 pm, marked present",
    });
  });

  it("is quiet about reports without times", () => {
    expect(stayOf({ attended: false, data: [{ Duration: 20 }] })).toEqual({
      isByHand: false,
      words: "",
    });
  });
});

const held = (
  id: string,
  title: string,
  number: number,
  day: number,
  more: object = {},
) => ({
  id,
  courseId: "mern",
  title,
  number,
  heldAt: new Date(2026, 11, day, 18),
  hasTime: false,
  isTaken: false,
  recorded: 0,
  present: 0,
  early: 0,
  report: null,
  ...more,
});
const course = (classes: ReturnType<typeof held>[], id = "mern") => ({
  id,
  title: id,
  students: 442,
  classes: classes.map((item) => ({ ...item, courseId: id })),
});

describe("toOverview", () => {
  it("puts the classes of all courses together, the newest first", () => {
    const { classes } = toOverview({
      courses: [
        course([
          held("a", "session-52", 52, 15),
          held("b", "Revision", 51, 13),
        ]),
        course([held("c", "Arrays", 3, 14)], "dsa"),
      ],
      openNames: null,
    });
    expect(classes.map(({ id }) => id)).toEqual(["a", "c", "b"]);
  });
});

describe("a report", () => {
  const report = { by: "LAKSHMI", at: "", presentFrom: 40, openNames: 1 };

  it("is there even when it placed nobody", () => {
    expect(hasAttendance({ isTaken: false, report })).toBe(true);
    expect(hasAttendance({ isTaken: true, report: null })).toBe(true);
    expect(hasAttendance({ isTaken: false, report: null })).toBe(false);
  });

  it("is what the trend needs, and only of one course", () => {
    const { classes } = toOverview({
      courses: [
        course([
          held("a", "session-3", 3, 15, { isTaken: true }),
          held("b", "session-2", 2, 13),
          held("c", "session-1", 1, 11, { report }),
        ]),
        course([held("d", "session-1", 1, 14, { isTaken: true })], "dsa"),
      ],
      openNames: null,
    });
    expect(trendOf(classes).map(({ id }) => id)).toEqual(["c", "a"]);
  });
});

describe("rowsOf", () => {
  const cls = (id: string) => ({
    id,
    title: id,
    heldAt: new Date(),
    minutes: 30,
  });
  const name = (text: string, isShared: boolean) => ({
    name: text,
    isShared,
    suggestion: null,
    classes: [cls("c1"), cls("c2")],
  });

  it("asks once for a name, and in each class for one that anybody can have", () => {
    const rows = rowsOf("mern", [
      name("anaya rao", false),
      name("iPhone", true),
    ]);
    expect(rows.map((row) => row.classes.map(({ id }) => id))).toEqual([
      ["c1", "c2"],
      ["c1"],
      ["c2"],
    ]);
    expect(new Set(rows.map(({ key }) => key)).size).toBe(3);
  });

  it("keeps the same name in two courses apart", () => {
    const [first] = rowsOf("mern", [name("anaya rao", false)]);
    const [second] = rowsOf("dsa", [name("anaya rao", false)]);
    expect(first!.key).not.toBe(second!.key);
  });
});
