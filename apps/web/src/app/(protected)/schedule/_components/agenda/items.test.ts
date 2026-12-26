import { describe, expect, it } from "vitest";

import type { Holiday, ScheduledClass, ScheduleItem } from "./items";
import {
  addMonths,
  canJoin,
  daysOfMonth,
  daysWords,
  factsOf,
  monthTitle,
  onDays,
  rangeOf,
  timeWords,
} from "./items";

const at = (iso: string) => new Date(`${iso}+05:30`);
const course = { id: "c1", title: "Web" };

const cls = (rest: Partial<ScheduledClass> = {}): ScheduledClass => ({
  kind: "class",
  id: "k1",
  title: "session-52",
  number: 52,
  course,
  start: at("2026-12-17T18:00"),
  end: at("2026-12-17T19:00"),
  recorded: false,
  hasVideo: false,
  ...rest,
});
const holiday = (start: string, end = start): Holiday => ({
  kind: "holiday",
  id: "h1",
  title: "Break",
  note: null,
  start: at(`${start}T00:00`),
  end: at(`${end}T00:00`),
  courseId: null,
  canEdit: false,
});

describe("the month", () => {
  it("is shown in whole weeks from Monday on", () => {
    const days = daysOfMonth("2026-12");
    expect(days[0]).toBe("2026-11-30");
    expect(days[days.length - 1]).toBe("2027-01-03");
    // February 2027 starts on a Monday and ends on a Sunday.
    expect(daysOfMonth("2027-02")).toHaveLength(28);
    expect(rangeOf(days)).toEqual({
      from: at("2026-11-30T00:00"),
      to: at("2027-01-04T00:00"),
    });
  });

  it("steps over the year", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2027-01", -1)).toBe("2026-12");
    expect(monthTitle("2027-01")).toBe("January 2027");
  });

  it("shows a long holiday on each of its days", () => {
    const items: ScheduleItem[] = [holiday("2026-12-24", "2026-12-26"), cls()];
    const days = onDays(items, daysOfMonth("2026-12"));
    const filled = [...days].filter(([, found]) => found.length > 0);
    expect(filled.map(([day]) => day)).toEqual([
      "2026-12-17",
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
    ]);
  });
});

describe("the words of a row", () => {
  it("say when something is", () => {
    expect(timeWords(cls())).toEqual(["6:00 pm", "to 7:00 pm"]);
    expect(timeWords(cls({ end: null }))).toEqual(["6:00 pm", ""]);
    expect(timeWords(cls({ recorded: true }))).toBeNull();
    expect(timeWords(holiday("2026-12-25"))).toEqual(["All day", ""]);
    expect(daysWords(holiday("2026-12-25"))).toBe("25 December");
    expect(daysWords(holiday("2026-12-25", "2027-01-01"))).toBe(
      "25 December to 1 January",
    );
    expect(daysWords(holiday("2027-01-01", "2027-01-02"))).toBe(
      "1 to 2 January",
    );
    expect(factsOf(holiday("2026-12-25", "2027-01-01"), true)).toEqual([
      "No classes",
      "Until 1 January",
    ]);
  });

  it("name the number only of a class with a name of its own", () => {
    expect(factsOf(cls(), false)).toEqual([]);
    expect(factsOf(cls({ title: "Closures" }), true)).toEqual([
      "Web",
      "Class 52",
    ]);
  });

  it("say how far the work is", () => {
    const due = (
      status: Extract<ScheduleItem, { kind: "due" }>["status"],
    ): ScheduleItem => ({
      ...{ kind: "due", id: "a1", title: "Assignment 11", course },
      ...{ start: at("2026-12-20T23:59"), status },
    });
    expect(factsOf(due(null), false)).toEqual([]);
    expect(factsOf(due({ kind: "waiting" }), false)).toEqual([
      "With your mentor",
    ]);
    expect(
      factsOf(due({ kind: "marked", score: 8, maxScore: 10 }), true),
    ).toEqual(["Web", "8 of 10"]);
  });
});

describe("joining", () => {
  it.each([
    ["17:49", false],
    ["17:50", true],
    ["19:00", true],
    ["19:01", false],
  ])("at %s: %s", (time, open) => {
    expect(canJoin(cls(), at(`2026-12-17T${time}`))).toBe(open);
  });

  it("is never offered for a recorded class", () => {
    const now = at("2026-12-17T18:30");
    expect(canJoin(cls({ recorded: true }), now)).toBe(false);
    expect(canJoin(cls({ end: null }), at("2026-12-17T19:30"))).toBe(true);
  });
});
