import { describe, expect, it } from "vitest";

import { dayCountsText, streakLabel, weekLine, type Streak } from "./words";

/** `x` done, `.` open, `-` a holiday, from Monday 14 December. */
const week = (
  marks: string,
  target: number,
  hasClasses = true,
): Streak["week"] => ({
  weekKey: "2026-12-14",
  target,
  hasClasses,
  activeDays: [...marks].filter((mark) => mark === "x").length,
  days: [...marks].map((mark, index) => ({
    day: `2026-12-${14 + index}`,
    isActive: mark === "x",
    protectedBy: mark === "-" ? "HOLIDAY" : null,
    because: [],
    study: { writtenSec: 0, openSec: 0, restsOn: null },
  })),
});
const say = (
  marks: string,
  target: number,
  {
    today = "2026-12-17",
    pace = target,
    bestRun = 31,
    hasClasses = true,
    hasEasyThing = true,
    codes = true,
  } = {},
) => {
  const { fact, next } = weekLine(
    { pace: pace as 3, bestRun, week: week(marks, target, hasClasses) },
    today,
    { hasEasyThing, codes },
  );
  return [fact, next].filter(Boolean).join(" ");
};

describe("the line about the week", () => {
  it.each([
    ["xxx....", 4, "3 of 4 days. One more and this week is done."],
    ["x......", 3, "1 of 3 days. Two more and this week is done."],
    ["xxxx...", 4, "This week is done. Every other day is extra."],
    ["xxxx...", 3, "This week is done. Every other day is extra."],
    ["-------", 0, "No goal this week. Every day is extra."],
  ])("%s with %i days a week", (marks, target, expected) => {
    expect(say(marks, target)).toBe(expected);
  });

  it("says what a holiday changes", () => {
    expect(say("x...-..", 2, { pace: 3 })).toBe(
      "1 of 2 days. Friday is a holiday, so you need one day less.",
    );
    expect(say("x..--..", 1, { pace: 3 })).not.toContain("less");
    expect(say("...---.", 2, { pace: 4 })).toBe(
      "0 of 2 days. Three days are holidays, so you need two days less.",
    );
    // A holiday that changes nothing is not worth a sentence.
    expect(say("x...-..", 3)).toContain("Two more");
  });

  it("begins with an invitation", () => {
    expect(say(".......", 3, { bestRun: 0 })).toBe(
      "Start with this and today gets its first tick.",
    );
    const without = { bestRun: 0, hasEasyThing: false };
    expect(say(".......", 3, without)).toBe(
      "Run a test or hand something in, and the day gets a tick.",
    );
    // A test is an exam to whoever learns law or nursing.
    expect(say(".......", 3, { ...without, codes: false })).toBe(
      "Write notes or hand something in, and the day gets a tick.",
    );
  });

  it("neither warns nor promises what cannot be reached", () => {
    const late = { today: "2026-12-20" };
    for (const marks of [".......", "x......", "xx....."]) {
      for (const target of [3, 4, 5]) {
        const line = say(marks, target, late);
        expect(line).not.toMatch(/lose|lost|ends|last|left|only|too few|must/i);
        if (target - [...marks].filter((mark) => mark === "x").length > 1)
          expect(line).toContain("Every day you learn counts.");
      }
    }
    expect(say(".......", 3, { hasClasses: false })).toContain(
      "There is no class this week",
    );
  });

  it("explains the number in the top bar", () => {
    expect(streakLabel({ run: 16, runWeeks: 5 })).toBe(
      "16 active days, 5 weeks without a gap",
    );
    expect(streakLabel({ run: 3, runWeeks: 1 })).toBe("3 active days");
    expect(streakLabel({ run: 1, runWeeks: 1 })).toBe("1 active day");
    expect(streakLabel({ run: 0, runWeeks: 0 })).toBe("Your week");
  });

  it("counts the day once it is there", () => {
    expect(dayCountsText({ run: 17 })).toBe("Today counts. 17 days.");
    expect(dayCountsText({ run: 1 })).toBe("Today counts. 1 day.");
  });
});
