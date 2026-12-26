import { describe, expect, it } from "vitest";

import { answerHint, answerWords, askedAt, isTitle, secondHref } from "./words";

describe("the words around a question", () => {
  it("lead to the second it is about", () => {
    expect(secondHref("c", "k", 760)).toBe(
      "/courses/class?id=c&classId=k&at=760",
    );
    expect(secondHref("c", "k", null)).toBe("/courses/class?id=c&classId=k");
  });

  it("ask for what fits", () => {
    const hint = (isOwn: boolean, answers: number, teaches = false) =>
      answerHint({ isOwn, answers, teaches });
    expect(hint(true, 0)).toBe("Add something");
    expect(hint(true, 2)).toBe("Write back");
    expect(hint(false, 0)).toBe("Do you know it?");
    expect(hint(false, 1)).toBe("Write an answer");
    expect(hint(false, 0, true)).toBe("Write an answer");
  });

  it("count and date", () => {
    expect([0, 1, 3].map(answerWords)).toEqual([
      "No answer yet",
      "1 answer",
      "3 answers",
    ]);
    expect(
      askedAt(
        new Date("2026-12-25T18:20:00+05:30"),
        new Date("2026-12-26T10:00:00+05:30"),
      ),
    ).toBe("Yesterday, 6:20 pm");
  });

  it("make a title only of a short question", () => {
    expect(isTitle("Why is minus times minus plus?")).toBe(true);
    expect(isTitle("It prints\n```js\nundefined\n```")).toBe(false);
    expect(isTitle("Why? ".repeat(80))).toBe(false);
  });
});
