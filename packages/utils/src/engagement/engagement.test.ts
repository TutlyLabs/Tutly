import { describe, expect, it } from "vitest";

import type { Mark } from "./index";
import {
  addDays,
  classCheckPoints,
  classDayOf,
  dailyQuestionPoints,
  dayKeyOf,
  daysBetween,
  daysOfWeek,
  endOfWeek,
  hasCaughtUp,
  isActiveDay,
  isDayKey,
  POINTS,
  qualityPoints,
  startOfDay,
  submissionPoints,
  weekKeyOf,
  weekKeyOfDay,
  weekTarget,
} from "./index";

const at = (iso: string) => new Date(iso);

describe("days", () => {
  it("changes at midnight in India, not in UTC", () => {
    expect(dayKeyOf(at("2026-12-26T18:29:59.999Z"))).toBe("2026-12-26");
    expect(dayKeyOf(at("2026-12-26T18:30:00.000Z"))).toBe("2026-12-27");
    expect(startOfDay("2026-12-27")).toEqual(at("2026-12-26T18:30:00.000Z"));
  });

  it("crosses months, years and leap days", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(daysBetween("2026-12-20", "2027-01-03")).toBe(14);
  });

  it("accepts only real days", () => {
    expect(isDayKey("2028-02-29")).toBe(true);
    for (const value of ["2027-02-29", "2027-13-01", "2027-1-1", "", "today"]) {
      expect(isDayKey(value), value).toBe(false);
    }
  });

  it("dates a class by its start, or by when it was added", () => {
    const createdAt = at("2026-12-01T00:00:00Z");
    const startTime = at("2026-12-04T19:00:00Z");
    expect(classDayOf({ startTime, createdAt })).toBe("2026-12-05");
    expect(classDayOf({ startTime: null, createdAt })).toBe("2026-12-01");
  });
});

describe("weeks", () => {
  it("run from Monday 00:00 to Sunday 23:59 in India", () => {
    expect(weekKeyOf(at("2026-12-20T18:29:59.999Z"))).toBe("2026-12-14");
    expect(weekKeyOf(at("2026-12-20T18:30:00.000Z"))).toBe("2026-12-21");
    expect(endOfWeek("2026-12-21")).toEqual(at("2026-12-27T18:30:00.000Z"));
  });

  it("give all seven days the same key", () => {
    const week = daysOfWeek("2026-12-28");
    expect(week[0]).toBe("2026-12-28");
    expect(week[6]).toBe("2027-01-03");
    expect(new Set(week.map(weekKeyOfDay))).toEqual(new Set(["2026-12-28"]));
  });
});

describe("points", () => {
  it("count work as on time for the whole due day", () => {
    const due = at("2026-12-26");
    expect(submissionPoints(at("2026-12-26T18:29:00Z"), due)).toBe(10);
    expect(submissionPoints(at("2026-12-26T18:30:00Z"), due)).toBe(6);
    expect(submissionPoints(at("2030-01-01"), null)).toBe(10);
  });

  it("score the best attempt out of 10", () => {
    const mark = (
      score: number,
      maxScore: number | null = null,
      source: string | null = null,
    ): Mark => ({ score, maxScore, source });

    expect(qualityPoints([])).toBeNull();
    expect(qualityPoints([[]])).toBeNull();
    expect(qualityPoints([[mark(8), mark(6)]])).toBe(7);
    expect(qualityPoints([[mark(4)], [mark(9)], [mark(2)]])).toBe(9);
    expect(qualityPoints([[mark(5, 50), mark(10)]])).toBe(3);
    expect(qualityPoints([[mark(25), mark(-3)]])).toBe(10);
    expect(qualityPoints([[mark(0, 0)]])).toBeNull();
    expect(qualityPoints([[mark(0)]])).toBe(0);
  });

  it("ignore results reported by the student's browser", () => {
    const faked: Mark = { score: 10, maxScore: 10, source: "tests" };
    const real: Mark = { score: 4, maxScore: 10, source: "manual_override" };
    expect(qualityPoints([[faked]])).toBeNull();
    expect(qualityPoints([[faked, real]])).toBe(4);
  });

  it("reward answering more than being right", () => {
    expect(dailyQuestionPoints(false)).toBe(3);
    expect(dailyQuestionPoints(true)).toBe(5);
    expect(classCheckPoints({ answered: 2, correct: 2, total: 3 })).toBe(0);
    expect(classCheckPoints({ answered: 3, correct: 2, total: 3 })).toBe(3);
    expect(classCheckPoints({ answered: 3, correct: 3, total: 3 })).toBe(5);
    expect(classCheckPoints({ answered: 0, correct: 0, total: 0 })).toBe(0);
  });

  it("allow seven days and 80% for catching up", () => {
    const watch = { watchedSec: 80, durationSec: 100, classDay: "2026-12-20" };
    expect(hasCaughtUp({ ...watch, day: "2026-12-27" })).toBe(true);
    expect(hasCaughtUp({ ...watch, day: "2026-12-28" })).toBe(false);
    expect(hasCaughtUp({ ...watch, day: "2026-12-19" })).toBe(false);
    const day = "2026-12-20";
    expect(hasCaughtUp({ ...watch, watchedSec: 79, day })).toBe(false);
    expect(hasCaughtUp({ ...watch, durationSec: 0, day })).toBe(false);
  });

  it("give most of a full week for taking part", () => {
    const week = { classes: 3, assignments: 2, practice: 3, days: 7 };
    const takingPart =
      week.classes * (POINTS.classAttended + POINTS.classCheckFinished) +
      week.assignments * POINTS.submittedOnTime +
      week.practice * POINTS.practice +
      week.days * POINTS.dailyAnswered;
    const beingRight =
      week.classes * POINTS.classCheckAllCorrect +
      week.assignments * POINTS.qualityMax +
      week.days * POINTS.dailyCorrect;
    expect(takingPart).toBe(95);
    expect(takingPart + beingRight).toBe(135);
  });
});

describe("pace", () => {
  it("lowers the target for protected days, rounding down", () => {
    expect(weekTarget(4, 7)).toBe(4);
    expect(weekTarget(4, 5)).toBe(2);
    expect(weekTarget(5, 6)).toBe(4);
    expect(weekTarget(3, 2)).toBe(0);
    expect(weekTarget(4, 0)).toBe(0);
  });

  it("makes a day active by one act or ten minutes of watching", () => {
    expect(isActiveDay({ kinds: [], watchedSec: 599 })).toBe(false);
    expect(isActiveDay({ kinds: [], watchedSec: 600 })).toBe(true);
    expect(isActiveDay({ kinds: ["PRACTICE"], watchedSec: 0 })).toBe(true);
  });
});
