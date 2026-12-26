import { describe, expect, it } from "vitest";

import { lookedAt } from "./looked-at";

const read = { found: 3, total: null, isPartial: false };
const say = (
  query: object,
  rest: Partial<Parameters<typeof lookedAt>[0]> = {},
) => lookedAt({ ...read, query: JSON.stringify(query), ...rest }, "me");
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
    expect(say({ model: "course" }, { found: null })).toBe(
      "Looked at the courses of your college.",
    );
    expect(say({ model: "course" }, { found: 1 })).toMatch(/, 1 result\.$/);
  });

  it("always says when it has not read everything", () => {
    const cut = { found: 25, total: 48, isPartial: true };
    const students = { model: "user", where: where(is("role", "STUDENT")) };
    expect(say(students, cut)).toBe(
      "Looked at the students of your college, the first 25 of 48.",
    );
    const unsaid = { model: "submission", where: where(is("status", "X")) };
    expect(say(unsaid, cut)).toBe("Looked at the first 25 of 48.");
    const inside = { found: 2, isPartial: true };
    expect(say({ model: "course" }, inside)).toBe(
      "Looked at the courses of your college.",
    );
    expect(say(unsaid, inside)).toBe(
      "Long lists in it were cut, so do not count them.",
    );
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
    expect(lookedAt({ ...read, query: null }, "me")).toBeNull();
    expect(lookedAt({ ...read, query: "not json" }, "me")).toBeNull();
  });
});
