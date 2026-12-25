import { describe, expect, it } from "vitest";

import type { CoursePerson, ReportLine } from ".";
import {
  findClass,
  isSharedName,
  matchReport,
  mergeJoins,
  minutesOf,
  withoutEmail,
} from ".";

const student = (username: string, name: string, email?: string) => ({
  username,
  name,
  email: email ?? `${username.toLowerCase()}@college.test`,
  isStaff: false,
});
const PEOPLE: CoursePerson[] = [
  student("24DIT05012", "Rohan Mehta"),
  student("24DIT05021", "Kabir Singh"),
  student("24DIT05030", "Priyanka Menon"),
  student("24DIT05036", "Sai Krishna", "sai@home.test"),
  student("24DIT050123", "Asha Nair"),
  { ...student("arjun", "Arjun Rao"), isStaff: true },
];
const line = (name: string, over: Partial<ReportLine> = {}): ReportLine => ({
  name,
  minutes: 30,
  ...over,
});
const placedAs = (name: string, over?: Partial<ReportLine>) => {
  const [person] = matchReport([line(name, over)], PEOPLE).placed;
  return person ? [person.username, person.by] : null;
};
const suggested = (name: string) =>
  matchReport([line(name)], PEOPLE).open[0]?.suggestion;

describe("who is behind a name", () => {
  it.each([
    "24DIT05012",
    "24dit05012 Rohan",
    "Rohan Mehta 24DIT05012",
    "Rohan_24-DIT-05012",
    "Rohan (24 dit 05012)",
  ])("finds the roll number in %j", (name) => {
    expect(placedAs(name)).toEqual(["24DIT05012", "ROLL_NUMBER"]);
  });

  it("does not take a longer number for a shorter one", () => {
    expect(placedAs("24DIT050123 Asha")).toEqual([
      "24DIT050123",
      "ROLL_NUMBER",
    ]);
    expect(placedAs("24DIT0501299")).toBeNull();
    expect(placedAs("124DIT05012")).toBeNull();
    expect(placedAs("24DIT05012 and 24DIT05021")).toBeNull();
  });

  it("believes the email address first", () => {
    const email = " SAI@home.test ";
    expect(placedAs("iPhone", { email })).toEqual(["24DIT05036", "EMAIL"]);
    expect(placedAs("24DIT05012", { email })).toEqual(["24DIT05036", "EMAIL"]);
  });

  it("only suggests by name", () => {
    expect(suggested("rohan  mehta")).toEqual({
      username: "24DIT05012",
      because: "SAME_NAME",
    });
    expect(suggested("PRIYANKA.M 5030")).toEqual({
      username: "24DIT05030",
      because: "NAME_AND_DIGITS",
    });
    expect(suggested("Sai K")).toEqual({
      username: "24DIT05036",
      because: "NAME",
    });
    expect(suggested("Someone Else")).toBeNull();
    expect(suggested("iPhone")).toBeNull();
  });

  it("suggests nobody when two fit", () => {
    const people = [...PEOPLE, student("24DIT05099", "Rohan Mehta")];
    expect(
      matchReport([line("Rohan Mehta")], people).open[0]?.suggestion,
    ).toBeNull();
  });

  it("remembers a name that was settled, but not one that anyone can have", () => {
    const settled = [
      { name: "Sonu", username: "24DIT05021" },
      { name: "iPhone", username: "24DIT05021" },
      { name: "Raju", username: "24DIT05021" },
      { name: "raju", username: "24DIT05012" },
    ];
    const { placed, open } = matchReport(
      [line("sonu"), line("iPhone"), line("Raju")],
      PEOPLE,
      settled,
    );
    expect(placed).toMatchObject([{ username: "24DIT05021", by: "SETTLED" }]);
    expect(open).toMatchObject([
      {
        name: "iPhone",
        suggestion: { username: "24DIT05021", because: "SETTLED_BEFORE" },
      },
      { name: "Raju", suggestion: null },
    ]);
  });

  it.each([
    "guest 2",
    "Galaxy A12",
    "Redmi Note 9",
    "POCO X3",
    "Moto G",
    "OnePlus Nord",
    "Infinix HOT 10",
    "TECNO SPARK",
    "narzo 50",
    "SM-A125F",
    "Samsung Galaxy S21 Ultra",
    "Galaxy Tab",
    "My phone",
    "Nokia 6.1 Plus",
  ])("knows that anyone can be %j", (name) => {
    expect(isSharedName(name)).toBe(true);
  });

  it.each(["Rohan's iPhone", "Om", "Sai K", "Redmi Rohan", "Sonu 5012"])(
    "takes %j for a person",
    (name) => {
      expect(isSharedName(name)).toBe(false);
    },
  );

  it("follows what staff chose for this report", () => {
    const chosen = [{ name: "iphone", username: "24DIT05021" }];
    const { placed } = matchReport([line("iPhone")], PEOPLE, [], chosen);
    expect(placed).toMatchObject([{ username: "24DIT05021", by: "STAFF" }]);
  });

  it("leaves staff out", () => {
    const lines = [
      line("Arjun Rao"),
      line("Host", { email: "arjun@college.test" }),
    ];
    expect(matchReport(lines, PEOPLE)).toEqual({
      placed: [],
      open: [],
      staff: ["Arjun Rao", "Host"],
    });
  });

  it("adds up the joins of one person and lets no email address out", () => {
    const email = "sai@home.test";
    const report = matchReport(
      [
        line("Sai", { email, minutes: 20 }),
        line("sai on phone", { email, minutes: 15 }),
        line("stranger@home.test", { email: "stranger@home.test" }),
      ],
      PEOPLE,
    );
    expect(report.placed).toMatchObject([
      { username: "24DIT05036", minutes: 35, joins: [{}, {}] },
    ]);
    expect(report.open).toMatchObject([{ name: "stranger" }]);
    expect(JSON.stringify(report)).not.toContain("@");
  });
});

describe("the time in a meeting", () => {
  const at = (minute: number) =>
    new Date(Date.UTC(2026, 6, 15, 12, minute)).toISOString();
  const stay = (from: number, to: number, minutes = to - from) => ({
    name: "Rohan",
    minutes,
    from: at(from),
    to: at(to),
  });

  it("counts two devices at once only once", () => {
    expect(minutesOf([stay(0, 30), stay(40, 60)])).toBe(50);
    expect(minutesOf([stay(0, 30), stay(10, 40)])).toBe(40);
    expect(minutesOf([stay(0, 60), stay(10, 20), stay(30, 70)])).toBe(70);
    expect(minutesOf([stay(0, 30, 31)])).toBe(31);
  });

  it("does not change when the same report is added again", () => {
    const joins = [stay(0, 30), stay(40, 60)];
    expect(mergeJoins(joins, joins)).toEqual(joins);
    const untimed = { name: "Rohan", minutes: 9, from: null, to: null };
    expect(mergeJoins([untimed], [untimed])).toEqual([untimed]);
  });

  it("drops the address from a name", () => {
    expect(withoutEmail("Sai <sai@home.test>")).toBe("Sai sai");
    expect(withoutEmail("Sai Krishna")).toBe("Sai Krishna");
  });
});

describe("the class of a report", () => {
  const time = (value: string) => new Date(`${value}:00+05:30`);
  const cls = (id: string, value: string, hasTime = false) => ({
    id,
    heldAt: time(value),
    hasTime,
  });
  const classes = [
    cls("alone", "2026-07-18T00:10"),
    cls("one", "2026-08-03T10:00"),
    cls("two", "2026-08-03T11:00"),
    cls("live", "2026-08-05T18:00", true),
    cls("late", "2026-08-05T21:00", true),
  ];

  it.each([
    ["2026-07-18T18:00", "alone", ["alone"]],
    ["2026-07-18T23:59", "alone", ["alone"]],
    ["2026-08-03T18:02", null, ["one", "two"]],
    ["2026-08-05T17:50", "live", ["live", "late"]],
    ["2026-08-05T20:58", "late", ["live", "late"]],
    ["2026-08-05T10:00", null, ["live", "late"]],
    ["2026-08-15T11:00", null, []],
  ])("starting at %s is %s", (start, classId, options) => {
    expect(findClass(time(start), classes)).toEqual({ classId, options });
  });
});
