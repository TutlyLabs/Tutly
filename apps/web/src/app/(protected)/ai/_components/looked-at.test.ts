import { describe, expect, it } from "vitest";

import { lookedAt } from "./looked-at";

const say = (query: object, found: number | null = 3) =>
  lookedAt(JSON.stringify(query), found, "me");
const where = (...conditions: object[]) => ({ combinator: "AND", conditions });
const is = (field: string, value: string) => ({ field, op: "equals", value });
const inCourse = (...conditions: object[]) => ({
  relationConditions: [{ relation: "course", mode: "is", conditions }],
});

describe("what the assistant looked at", () => {
  it.each([
    [
      { model: "user", where: where(is("role", "MENTOR")) },
      "Looked at the mentors of your college, 3 results.",
    ],
    [
      { model: "course", where: where(is("createdById", "me")) },
      "Looked at your courses, 3 results.",
    ],
    [
      {
        model: "attachment",
        where: {
          ...where(is("attachmentType", "ASSIGNMENT")),
          ...inCourse(is("title", "HTML-CSS-JS")),
        },
      },
      "Looked at the assignments of HTML-CSS-JS, 3 results.",
    ],
    [
      { model: "class", where: inCourse(is("createdById", "me")) },
      "Looked at the classes of your courses, 3 results.",
    ],
  ])("is one sentence: %j", (query, words) => {
    expect(say(query)).toBe(words);
  });

  it("counts only what is a list", () => {
    expect(say({ model: "course" }, null)).toBe(
      "Looked at the courses of your college.",
    );
    expect(say({ model: "course" }, 1)).toMatch(/, 1 result\.$/);
  });

  it.each([
    { model: "submission", where: where(is("status", "SUBMITTED")) },
    { model: "course", where: where(is("createdById", "somebody else")) },
    { model: "user", where: where(is("role", "OWNER")) },
    {
      model: "user",
      where: {
        combinator: "OR",
        conditions: [is("role", "MENTOR"), is("role", "STUDENT")],
      },
    },
    {
      model: "user",
      where: {
        relationConditions: [
          { relation: "course", mode: "none", conditions: [is("title", "A")] },
        ],
      },
    },
    { model: "secrets" },
  ])("says nothing rather than half of it: %j", (query) => {
    expect(say(query)).toBeNull();
  });

  it("says nothing without a readable query", () => {
    expect(lookedAt(null, 1, "me")).toBeNull();
    expect(lookedAt("not json", 1, "me")).toBeNull();
  });
});
