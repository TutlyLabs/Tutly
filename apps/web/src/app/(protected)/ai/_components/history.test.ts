import { describe, expect, it } from "vitest";

import type { Exchange } from "./history";
import { contextOf, problemOf } from "./history";

const make = (id: number, rest: Partial<Exchange> = {}): Exchange => ({
  id,
  question: `Question ${id}`,
  answer: `Answer ${id}`,
  query: "{}",
  found: 1,
  total: null,
  isPartial: false,
  error: null,
  ...rest,
});

describe("what the assistant remembers", () => {
  it("is the last three answers, without what failed", () => {
    const context = contextOf([
      ...[make(1), make(2), make(3, { answer: null })],
      ...[make(4), make(5)],
    ]);
    expect(context).not.toContain("Question 1");
    expect(context).not.toContain("Question 3");
    expect(context.match(/User: Question \d/g)).toEqual([
      "User: Question 2",
      "User: Question 4",
      "User: Question 5",
    ]);
  });

  it("stays short, however long an answer was", () => {
    const long = make(1, { answer: "x".repeat(50_000) });
    expect(contextOf([long, long, long]).length).toBeLessThan(5_000);
  });
});

describe("errors", () => {
  it("are said in plain words", () => {
    const vague = problemOf(
      "I couldn't turn that into a supported query. where.x: bad",
    );
    expect(vague.words).toMatch(/^This question is not possible yet/);
    expect(vague.canRetry).toBe(false);
    for (const message of ["Query execution failed", undefined]) {
      expect(problemOf(message)).toEqual({
        words: "That did not work.",
        canRetry: true,
      });
    }
  });
});
