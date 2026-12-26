import { describe, expect, it } from "vitest";

import { linkNames } from "./assistant-links";

const results = [
  {
    username: "24DIT0507",
    enrolledUsers: [{ course: { id: "c-1" }, submission: [{ id: "a 1" }] }],
    createdAt: new Date(),
    mentor: null,
  },
];

describe("names in an answer", () => {
  it("lead to their page when the results have them", () => {
    expect(
      linkNames("| [Ananya](person:24DIT0507) | [Web](course:c-1) |", results),
    ).toBe("| [Ananya](/u/24DIT0507) | [Web](/courses/detail?id=c-1) |");
    expect(linkNames("[Cart](assignment:a1)", { id: "a1" })).toBe(
      "[Cart](/assignments/detail?id=a1)",
    );
  });

  it("stay names when the model has invented the id", () => {
    expect(linkNames("[Web](course:c-2) and [x](https://a.b)", results)).toBe(
      "Web and [x](https://a.b)",
    );
    expect(linkNames("[Web](course:../../x)", 3)).toBe("Web");
  });
});
