import { describe, expect, it } from "vitest";

import type { Todo, Tracker, TrackerEntry, WorkItem } from "../planner/types";
import { entry, todo, tracker, work } from "../planner/test-kit";
import { trackedOf } from "../planner/trackers";
import { fitWords } from "./lines";
import { cardWeek, isCardTime, ownThing, thingsOf } from "./things";
import { focusWords, listWords, weekWords } from "./words";

const WEEK = "2026-12-14";
const on = (day: number, time = "10:00") =>
  new Date(`2026-12-${day}T${time}:00+05:30`);

const weekOf = ({
  todos = [],
  items = [],
  trackers = [],
  entries = [],
}: {
  todos?: Todo[];
  items?: WorkItem[];
  trackers?: Tracker[];
  entries?: TrackerEntry[];
}) =>
  thingsOf({ todos, work: items, tracked: trackedOf(trackers, entries) }, WEEK);

const SHEET = tracker({
  id: "dsa",
  title: "DSA sheet",
  items: ["a", "b", "c", "d"].map((id) => ({
    id,
    title: id,
    group: id === "d" ? "Trees" : "Linked lists",
    link: null,
  })),
});
const tick = (itemId: string, day: number) =>
  entry({ trackerId: "dsa", itemId, day: `2026-12-${day}` });

describe("what was finished in a week", () => {
  it("begins with a part of a list that was completed", () => {
    const { things } = weekOf({
      trackers: [SHEET],
      entries: [tick("a", 14), tick("b", 14), tick("c", 19)],
    });
    expect(things).toEqual([
      {
        id: "dsa:0",
        title: "Linked lists",
        of: "3 problems, DSA sheet",
        words: "Linked lists. Done.",
        small: "3 problems in 2 days",
        days: [2, 0, 0, 0, 0, 1, 0],
        trackerId: "dsa",
      },
    ]);
  });

  it("counts a list that goes on, and leaves out other weeks", () => {
    const { things } = weekOf({
      trackers: [SHEET],
      entries: [tick("a", 13), tick("b", 17)],
    });
    expect(things).toMatchObject([
      { words: "1 problem. DSA sheet.", small: "2 of 4 so far" },
    ]);
  });

  it("knows habits and minutes", () => {
    const { things } = weekOf({
      trackers: [
        tracker({ id: "s", title: "Sketching", kind: "DAILY" }),
        tracker({
          id: "g",
          title: "Guitar",
          kind: "AMOUNT",
          unit: "minutes",
          perDay: 30,
        }),
      ],
      entries: [
        ...[14, 15, 16].map((day) =>
          entry({ trackerId: "s", day: `2026-12-${day}` }),
        ),
        entry({ trackerId: "g", day: "2026-12-17", amount: 80 }),
      ],
    });
    expect(things.map(({ words, small }) => [words, small])).toEqual([
      ["Sketching. Three days.", "One day at a time"],
      ["1 h 20 min. Guitar.", "1 h 20 min on Thursday"],
    ]);
  });

  it("shows todos only with steps, so that nothing private slips in", () => {
    const { things, days } = weekOf({
      todos: [
        todo({ id: "record", title: "DBMS record: experiments 6 to 8" }),
        todo({ parentId: "record", doneAt: on(15) }),
        todo({ parentId: "record", doneAt: on(16) }),
        todo({ title: "Talk to the doctor", doneAt: on(16) }),
      ],
    });
    expect(things).toMatchObject([
      { title: "DBMS record", words: "Two steps. DBMS record." },
    ]);
    expect(days).toEqual([0, 1, 2, 0, 0, 0, 0]);
  });

  it("names assignments and classes", () => {
    const watched = (classNumber: number, day: number) =>
      work({ kind: "WATCH", classNumber, doneAt: on(day) });
    const { things } = weekOf({
      items: [
        watched(50, 14),
        watched(52, 16),
        watched(51, 15),
        work({
          title: "Fetch Users",
          doneAt: on(18),
          tests: { passed: 3, total: 3 },
        }),
      ],
    });
    expect(things.map(({ words, small }) => [words, small])).toEqual([
      ["Fetch Users.", "Handed in. 3 of 3 tests pass"],
      ["Classes 50 to 52.", "MERN, in 3 days"],
    ]);
  });

  it("is nothing without anything done, and takes one's own words", () => {
    const { things, days } = weekOf({ todos: [todo()] });
    expect(things).toEqual([]);
    expect(ownThing("I get fractions now", days).small).toBe("");
    expect(ownThing("Yes", [0, 0, 0, 1, 0, 0, 0]).small).toBe(
      "1 thing done on Thursday",
    );
  });
});

describe("the time of the card", () => {
  it.each([
    ["on Sunday afternoon", on(20, "17:59"), WEEK, false],
    ["on Sunday evening", on(20, "18:00"), WEEK, true],
    ["just before midnight", on(20, "23:59"), WEEK, true],
    ["on Monday", on(21, "00:00"), WEEK, false],
    ["on Saturday evening", on(19, "20:00"), "2026-12-07", false],
  ])("%s", (_name, now, week, isTime) => {
    expect(cardWeek(now)).toBe(week);
    expect(isCardTime(now)).toBe(isTime);
  });
});

describe("the words", () => {
  it("name the week and what is in it", () => {
    expect(weekWords(WEEK)).toBe("14 to 20 December");
    expect(weekWords("2026-12-28")).toBe("28 December to 3 January");
    expect(focusWords(95)).toBe("1 h 35 min of focus");
    expect(focusWords(690)).toBe("11 hours of focus");
    const three = ["Linked lists", "2 steps", "Class 52"].map((title) =>
      ownThing(title, []),
    );
    expect(listWords(three)).toBe("Linked lists, 2 steps and Class 52.");
    expect(listWords(three.slice(0, 1))).toBe("Linked lists.");
    const long = ownThing("Assignment 8: Fetch Users", []);
    expect(listWords([long])).toBe("Assignment 8.");
  });

  /** Each half as wide as it is high. */
  const letters = (text: string) => ({
    width: text.length / 2,
    up: 0.9,
    down: 0.4,
  });

  it("stand as large as they fit", () => {
    const fit = (text: string) =>
      fitWords(text, { width: 952, height: 592, largest: 206 }, letters);
    expect(fit("Linked lists. Done.").lines).toEqual([
      "Linked",
      "lists.",
      "Done.",
    ]);
    const long = fit("Assignment 8: Fetch Users using Async and Await.");
    expect(long.lines).toHaveLength(4);
    for (const line of long.lines)
      expect((line.length / 2) * long.size).toBeLessThanOrEqual(952);
    expect(fit("Yes.")).toMatchObject({ lines: ["Yes."], size: 206 });
    for (const { size, height } of [long, fit("Yes.")])
      expect(size * height).toBeLessThanOrEqual(592);
  });

  it.each(["मैंने पूरा अध्याय पढ़ लिया", "میں نے پورا باب پڑھ لیا"])(
    "keep the signs of two lines apart: %s",
    (text) => {
      const { lines, size, baselines, height } = fitWords(
        text,
        { width: 952, height: 592, largest: 206 },
        letters,
      );
      expect(lines.length).toBeGreaterThan(1);
      expect(baselines[1]! - baselines[0]!).toBeCloseTo(1.36);
      expect(size * height).toBeLessThanOrEqual(592);
    },
  );

  it("place Latin letters as they are drawn", () => {
    const { baselines } = fitWords(
      "Linked lists. Done.",
      { width: 952, height: 592, largest: 206 },
      letters,
    );
    expect(baselines[1]! - baselines[0]!).toBeCloseTo(0.93);
  });
});
