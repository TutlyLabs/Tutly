import { describe, expect, it } from "vitest";

import type { MeetingReport } from "./read-table";
import {
  linesPerClass,
  matchClass,
  placeFile,
  staysOf,
  totalsOf,
  toSave,
  unknownNames,
  withAnswers,
  type HeldClass,
  type ReportFile,
} from "./upload";

const at = (day: string, time = "18:00") => new Date(`${day}T${time}:00+05:30`);

const held = (
  id: string,
  day: string,
  more: Partial<HeldClass> = {},
): HeldClass => ({
  id,
  courseId: "mern",
  heldAt: at(day, "00:00"),
  hasTime: false,
  recorded: 0,
  ...more,
});

const file = (
  id: string,
  day: string | null,
  lines: MeetingReport["lines"] = [],
  time?: string,
): ReportFile => ({
  id,
  name: `${id}.csv`,
  report: { start: day ? at(day, time) : null, lines },
});

const stay = (
  name: string,
  minutes: number,
  email?: string,
  day = "2026-08-03",
) => ({
  name,
  email,
  minutes,
  from: at(day),
  to: new Date(at(day).getTime() + minutes * 60_000),
});

const people = [
  {
    username: "24DIT05007",
    name: "Ananya Rao",
    email: "ananya@home.test",
    isStaff: false,
  },
  { username: "24DIT05021", name: "Kabir Khan", email: null, isStaff: false },
  { username: "LAKSHMI", name: "Lakshmi Iyer", email: null, isStaff: true },
];
const context = { people, settled: [] };

describe("placeFile", () => {
  const classes = [
    held("c6", "2026-08-03"),
    held("d3", "2026-08-03", { courseId: "dsa" }),
    held("c7", "2026-08-05"),
    held("c8", "2026-08-07", { recorded: 40 }),
  ];

  it("finds the only class of the day", () => {
    expect(placeFile(file("a", "2026-08-05"), classes, undefined)).toEqual({
      is: "PLACED",
      classId: "c7",
    });
  });

  it("asks when there are two, none, or no times in the file", () => {
    const place = (day: string | null) =>
      placeFile(file("a", day), classes, undefined);
    expect(place("2026-08-03")).toEqual({ is: "OPEN", options: ["c6", "d3"] });
    expect(place("2026-08-15")).toEqual({ is: "OPEN", options: [] });
    expect(place(null)).toEqual({ is: "OPEN", options: [] });
    expect(
      placeFile({ id: "a", name: "a.xlsx", report: null }, classes, undefined),
    ).toEqual({ is: "NO_REPORT" });
  });

  it("asks before a class gets a second report", () => {
    const second = file("a", "2026-08-07");
    expect(placeFile(second, classes, undefined)).toEqual({
      is: "SECOND",
      classId: "c8",
    });
    expect(placeFile(second, classes, { classId: "c8", mode: "ADD" })).toEqual({
      is: "PLACED",
      classId: "c8",
      mode: "ADD",
    });
  });

  it("follows what staff chose", () => {
    const open = file("a", "2026-08-03");
    expect(placeFile(open, classes, { classId: "d3" })).toMatchObject({
      is: "PLACED",
      classId: "d3",
    });
    expect(placeFile(open, classes, { leftOut: true })).toEqual({
      is: "LEFT_OUT",
    });
  });
});

describe("matching all files together", () => {
  const classes = [held("c6", "2026-08-03"), held("c7", "2026-08-05")];
  const files = [
    file("first", "2026-08-03", [
      stay("anaya", 41, "ananya@home.test"),
      stay("sai k", 30),
      stay("Lakshmi Iyer", 70),
    ]),
    // The same meeting, started a second time.
    file("again", "2026-08-03", [stay("24dit05021 kabir", 35)]),
    file("next", "2026-08-05", [
      stay("Sai K", 55, undefined, "2026-08-05"),
      stay("guest 2", 12, undefined, "2026-08-05"),
    ]),
  ];
  const match = (answers: [string, string | null][] = []) =>
    linesPerClass(
      files.map((it) => ({
        file: it,
        place: placeFile(it, classes, undefined),
      })),
      classes,
    ).map((lines) => withAnswers(matchClass(lines, context), new Map(answers)));

  it("makes one report per class", () => {
    const reports = match();
    expect(reports.map(({ classId }) => classId)).toEqual(["c6", "c7"]);
    expect(reports[0]!.placed.map(({ username }) => username)).toEqual([
      "24DIT05007",
      "24DIT05021",
    ]);
    expect(reports[0]!.staff).toEqual(["Lakshmi Iyer"]);
  });

  it("asks for a name once, the most frequent first", () => {
    expect(unknownNames(match())).toEqual([
      {
        key: "sai k",
        name: "sai k",
        classIds: ["c6", "c7"],
        courseIds: ["mern"],
        shortest: 30,
        longest: 55,
        suggestion: null,
      },
      expect.objectContaining({ name: "guest 2", classIds: ["c7"] }),
    ]);
  });

  it("asks per class for a name that anyone can have", () => {
    const phone = (day: string) =>
      file(day, day, [stay("iPhone", 45, undefined, day)]);
    const reports = linesPerClass(
      [phone("2026-08-03"), phone("2026-08-05")].map((it) => ({
        file: it,
        place: placeFile(it, classes, undefined),
      })),
      classes,
    ).map((lines) => matchClass(lines, context));
    const names = unknownNames(reports);
    expect(names.map(({ key }) => key)).toEqual(["c6 iphone", "c7 iphone"]);

    const answers = new Map([["c6 iphone", "24DIT05021"]]);
    const answered = reports.map((report) => withAnswers(report, answers));
    expect(answered.map(({ placed }) => placed.length)).toEqual([1, 0]);
    expect(toSave(answered[0]!, 40, answers).settled).toEqual([]);
  });

  it("places a chosen name everywhere, and forgets one that is left out", () => {
    const answers: [string, string | null][] = [
      ["sai k", "24DIT05021"],
      ["c7 guest 2", null],
    ];
    const reports = match(answers);
    expect(unknownNames(reports)).toEqual([]);
    expect(totalsOf(reports, 40)).toEqual([
      { classId: "c6", present: 1, early: 1 },
      { classId: "c7", present: 1, early: 0 },
    ]);
    expect(toSave(reports[1]!, 40, new Map(answers))).toMatchObject({
      classId: "c7",
      presentFrom: 40,
      people: [{ username: "24DIT05021" }],
      open: [],
      settled: [{ name: "Sai K", username: "24DIT05021" }],
    });
  });

  it("sends no email address", () => {
    const sent = match().map((report) => toSave(report, 40, new Map()));
    expect(JSON.stringify(sent)).not.toContain("@");
  });

  it("counts how long people stayed", () => {
    const { step, bars } = staysOf(match());
    expect(step).toBe(5);
    expect(bars[7]).toBe(1);
    expect(bars[8]).toBe(1);
    expect(bars.reduce((sum, n) => sum + n)).toBe(2);
  });
});
