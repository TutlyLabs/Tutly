import { describe, expect, it } from "vitest";

import {
  averages,
  explainText,
  finds,
  isIn,
  marksRows,
  missingText,
  namesOf,
  whenWords,
  type Failing,
  type Group,
  type Student,
} from "./results";

const student = (changes: Partial<Student>): Student => ({
  id: "u1",
  username: "24DIT05007",
  name: "Ananya Rao",
  image: null,
  handIns: 0,
  lastAt: null,
  isWaiting: false,
  runId: null,
  passed: null,
  total: null,
  score: null,
  maxScore: null,
  savedAt: null,
  ...changes,
});
const done = (passed: number, handIns = 1) =>
  student({
    handIns,
    passed,
    total: 4,
    score: passed * 10,
    maxScore: 40,
    lastAt: new Date("2026-12-24T04:00:00Z"),
  });

describe("the groups", () => {
  const groupsOf = (one: Student) =>
    (Object.keys(isIn) as Group[]).filter((name) => isIn[name](one));

  it("has a place for everybody", () => {
    expect(groupsOf(done(4))).toEqual(["HANDED_IN", "ALL_PASS"]);
    expect(groupsOf(done(3))).toEqual(["HANDED_IN", "NOT_YET"]);
    expect(groupsOf(student({ handIns: 1, isWaiting: true }))).toEqual([
      "HANDED_IN",
      "NOT_YET",
    ]);
    expect(groupsOf(student({}))).toEqual(["NOT_STARTED"]);
  });

  it("finds by name and by roll number", () => {
    expect(finds(" rao ")(student({}))).toBe(true);
    expect(finds("5007")(student({}))).toBe(true);
    expect(finds("khan")(student({}))).toBe(false);
  });
});

it("counts only who has a result in the average", () => {
  expect(averages([done(4), done(1, 4), student({ handIns: 1 })])).toEqual({
    points: 25,
    handIns: 2,
  });
  expect(averages([student({})])).toEqual({ points: null, handIns: null });
});

describe("the messages", () => {
  const failing: Failing = {
    id: "t9",
    number: 9,
    isHidden: false,
    students: 143,
    outcome: "CRASHED",
    input: "0",
    hint: null,
  };

  it("explains a test, and gives away no hidden input", () => {
    expect(explainText("Longest climb", failing, "LINK")).toBe(
      "Many of you are stuck at test 9 of “Longest climb”: most programs crash there.\n\nThe input is: 0\n\nLINK",
    );
    const hidden = {
      ...failing,
      isHidden: true,
      input: "secret",
      hint: "Zero?",
    };
    const text = explainText("Longest climb", hidden, "LINK");
    expect(text).not.toContain("secret");
    expect(text).toContain("A hint: Zero?");
  });

  it("names the day only while something can still be handed in", () => {
    const now = new Date("2026-12-26T04:00:00Z");
    const due = new Date("2026-12-27T11:30:00Z");
    expect(missingText("Longest climb", due, "LINK", now)).toContain(
      "is still open. It is due tomorrow, 5:00 pm.",
    );
    expect(missingText("Longest climb", now, "LINK", now)).toContain(
      "I have nothing from you yet",
    );
  });
});

it("gives every student a line in the file, also without a mark", () => {
  const [head, first, second] = marksRows([done(3), student({})], 40, 4);
  expect(head).toHaveLength(8);
  expect(first).toEqual([
    "24DIT05007",
    "Ananya Rao",
    30,
    40,
    3,
    4,
    1,
    "2026-12-24 09:30",
  ]);
  expect(second).toEqual([
    "24DIT05007",
    "Ananya Rao",
    null,
    40,
    null,
    4,
    0,
    null,
  ]);
});

it("names a few people, and counts the rest", () => {
  const people = ["Asha", "Bilal", "Chitra", "Dev"].map((name) => ({ name }));
  expect(namesOf(people.slice(0, 2))).toBe("Asha and Bilal");
  expect(namesOf(people.slice(0, 3))).toBe("Asha, Bilal and Chitra");
  expect(namesOf(people)).toBe("Asha, Bilal and 2 more");
});

it("gives the time only for today", () => {
  const now = new Date("2026-12-26T12:00:00Z");
  expect(whenWords(new Date("2026-12-26T10:42:00Z"), now)).toBe(
    "Today, 4:12 pm",
  );
  expect(whenWords(new Date("2026-12-25T10:42:00Z"), now)).toBe("Yesterday");
});
