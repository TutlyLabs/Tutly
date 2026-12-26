import { describe, expect, it } from "vitest";

import type { DayKey } from "@tutly/utils/engagement";
import { addDays, daysOfWeek } from "@tutly/utils/engagement";

import type { Calendar, PaceChoice, Protection } from "./streak";
import { returnOf } from "./comeback";
import { paceOf, streakOf } from "./streak";

// Mondays.
const W1 = "2026-11-30";
const W2 = "2026-12-07";
const W3 = "2026-12-14";
const W4 = "2026-12-21";

/** Monday is 1. */
const on = (week: DayKey, ...weekdays: number[]) =>
  weekdays.map((weekday) => addDays(week, weekday - 1));

const open: Calendar = () => null;
const closed =
  (days: DayKey[], why: Protection = "HOLIDAY"): Calendar =>
  (day) =>
    days.includes(day) ? why : null;

const streak = (
  activeDays: DayKey[],
  today: DayKey,
  {
    paces = [{ fromWeek: "2026-01-05", pace: 4 }],
    calendar = open,
  }: { paces?: PaceChoice[]; calendar?: Calendar } = {},
) => streakOf({ activeDays, paces, calendar, today });

describe("streak", () => {
  it("grows with every active day", () => {
    const days = on(W1, 1, 2, 3, 4);
    expect(streak(days.slice(0, 1), addDays(W1, 0)).run).toBe(1);
    expect(streak(days, addDays(W1, 3)).run).toBe(4);
  });

  it("is nothing yet for a new student", () => {
    expect(streak([], addDays(W1, 2))).toMatchObject({
      run: 0,
      bestRun: 0,
      week: { weekKey: W1, activeDays: 0 },
    });
  });

  it("does not end before the week closes", () => {
    const days = [...on(W1, 1, 2, 3, 4), ...on(W2, 1)];
    const sunday = addDays(W2, 6);
    expect(streak(days, sunday).run).toBe(5);
    expect(streak(days, addDays(sunday, 1))).toMatchObject({
      run: 0,
      bestRun: 5,
    });
  });

  it("starts again on the next active day and remembers the best run", () => {
    const days = [...on(W1, 1, 2, 3, 4), ...on(W2, 1), ...on(W3, 3)];
    expect(streak(days, addDays(W3, 2))).toMatchObject({ run: 1, bestRun: 5 });
  });

  it("counts the weeks of a run, but not one that was free", () => {
    const free = { calendar: closed(daysOfWeek(W2)) };
    const days = [...on(W1, 1, 2, 3, 4), ...on(W3, 1, 2, 3, 4)];
    expect(streak(days.slice(0, 1), W1).runWeeks).toBe(1);
    expect(streak(days, addDays(W3, 6), free).runWeeks).toBe(2);
    // The new week counts from its first active day.
    expect(streak(days, W4, free)).toMatchObject({ run: 8, runWeeks: 2 });
    expect(streak([...days, W4], W4, free).runWeeks).toBe(3);
    // Without the free week the run ended, and a new one began.
    expect(streak(days, addDays(W3, 6))).toMatchObject({ run: 4, runWeeks: 1 });
    expect(streak([], W1).runWeeks).toBe(0);
  });

  it("asks a run that starts late in the week only for what is left", () => {
    // Friday to Sunday are three days: 4 x 3 / 7 rounds down to 1.
    expect(streak([], addDays(W3, 4)).week.target).toBe(1);
    const friday = on(W3, 5);
    expect(streak(friday, addDays(W3, 5)).week.target).toBe(1);
    expect(streak(friday, W4).run).toBe(1);
    expect(streak(friday, W4).week.target).toBe(4);
  });

  it("lowers the target for holidays", () => {
    const days = [...on(W1, 1, 2, 3, 4), ...on(W2, 1, 2)];
    const calendar = closed(on(W2, 3, 4));
    expect(streak(days, W3).run).toBe(0);
    expect(streak(days, W3, { calendar }).run).toBe(6);
  });

  it("skips a week without open days", () => {
    const days = on(W1, 1, 2, 3, 4);
    const calendar = closed(daysOfWeek(W2));
    expect(streak(days, W3, { calendar }).run).toBe(4);
    const during = streak(days, addDays(W2, 2), { calendar });
    expect(during.week.target).toBe(0);
    expect(during.week.days.every((day) => day.protectedBy === "HOLIDAY")).toBe(
      true,
    );
  });

  it("is restored by attendance or a holiday entered later", () => {
    const missed = [...on(W1, 1, 2, 3, 4), ...on(W2, 1, 2, 3)];
    expect(streak(missed, W3).run).toBe(0);
    expect(streak([...missed, ...on(W2, 4)], W3).run).toBe(8);
    const free = closed(on(W2, 4, 5, 6, 7));
    expect(streak(missed, W3, { calendar: free }).run).toBe(7);
  });

  it("judges every week by the pace of that week", () => {
    const paces = [
      { fromWeek: W2, pace: 5 },
      { fromWeek: W3, pace: 3 },
    ];
    expect([W1, W2, W3, W4].map((week) => paceOf(paces, week))).toEqual([
      3, 5, 3, 3,
    ]);
    const days = [...on(W1, 1, 2, 3, 4), ...on(W2, 1, 2, 3, 4)];
    expect(streak(days, W3, { paces }).run).toBe(0);
    expect(streak(days, W3, { paces: paces.slice(1) }).run).toBe(8);
  });

  it("falls back to the default for an unknown pace", () => {
    expect(paceOf([{ fromWeek: W1, pace: 9 }], W1)).toBe(3);
  });

  it("crosses a new year", () => {
    const week = "2026-12-28";
    const days = [...on(week, 1, 2, 5, 7), ...on(addDays(week, 7), 1)];
    expect(days).toContain("2027-01-03");
    expect(streak(days, "2027-01-04").run).toBe(5);
  });
});

describe("coming back", () => {
  const back = (
    activeDays: DayKey[],
    today: DayKey,
    calendar: Calendar = open,
  ) => returnOf({ activeDays, today, calendar });

  it("needs seven days away", () => {
    expect(back(["2026-12-01"], "2026-12-08")).toBeNull();
    expect(back(["2026-12-01"], "2026-12-09")).toEqual({
      lastActiveDay: "2026-12-01",
      returnedOn: "2026-12-09",
    });
  });

  it("does not count holidays and exams as time away", () => {
    const calendar = closed(["2026-12-05"]);
    expect(back(["2026-12-01"], "2026-12-09", calendar)).toBeNull();
    expect(back(["2026-12-01"], "2026-12-10", calendar)).not.toBeNull();
  });

  it("stays open for a week after the return", () => {
    const days = ["2026-12-01", "2026-12-10", "2026-12-11"];
    expect(back(days, "2026-12-11")?.returnedOn).toBe("2026-12-10");
    expect(back(days, "2026-12-16")?.returnedOn).toBe("2026-12-10");
    expect(back(days, "2026-12-17")).toBeNull();
  });

  it("is not for someone who never started", () => {
    expect(back([], "2026-12-09")).toBeNull();
    expect(back(["2026-12-09"], "2026-12-09")).toBeNull();
  });
});
