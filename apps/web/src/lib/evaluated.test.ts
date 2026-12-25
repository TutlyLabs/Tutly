import { describe, expect, it } from "vitest";

import { countedAttempt, evaluationLabel } from "./evaluated";

const mark = (score: number, maxScore: number | null = null) => ({
  category: "OTHER",
  score,
  maxScore,
});
const tests = (score: number, maxScore: number | null) => ({
  category: "TESTS",
  score,
  maxScore,
});

describe("evaluationLabel", () => {
  it.each([
    ["stored maximums", [mark(9, 10), tests(9, 10)], "Evaluated, 18/20"],
    ["a mark from the form", [mark(8)], "Evaluated, 8/10"],
    ["a mark and a test run", [mark(8), tests(5, 6)], "Evaluated, 13/16"],
    ["a mark of zero", [mark(0)], "Evaluated, 0/10"],
    ["a score above what the form takes", [mark(18)], "Evaluated, 18"],
    ["tests without a maximum", [mark(8), tests(4, null)], "Evaluated, 12"],
    ["no category", [{ score: 7 }], "Evaluated, 7"],
    ["no marks", [], "Evaluated"],
  ])("says it for %s", (_, points, label) => {
    expect(evaluationLabel({ points })).toBe(label);
  });
});

describe("countedAttempt", () => {
  it("takes the best attempt with marks", () => {
    const first = { points: [mark(6)] };
    const best = { points: [mark(9)] };
    const waiting = { points: [] };
    expect(countedAttempt([first, best, waiting])).toBe(best);
  });

  it("prefers a mark of zero to a review without marks", () => {
    const zero = { points: [mark(0)] };
    const reviewed = { points: [], review: { status: "REVIEWED" } };
    expect(countedAttempt([reviewed, zero])).toBe(zero);
  });

  it("finds nothing while everything is under review", () => {
    expect(
      countedAttempt([{ points: [], review: { status: "NEEDS_REVIEW" } }]),
    ).toBeUndefined();
  });
});
