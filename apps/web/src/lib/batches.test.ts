import { describe, expect, it } from "vitest";

import { groupCourses } from "./batches";

const groups = (...titles: string[]) =>
  groupCourses(titles.map((title) => ({ id: title, title }))).map(
    ({ title, courses }) => [title, courses.map(({ label }) => label)],
  );

describe("groupCourses", () => {
  it("puts the batches of one course together", () => {
    expect(
      groups("Web (Batch-10) 2026", "Web (Batch-2) 2026", "DSA [Batch-1]"),
    ).toEqual([
      ["Web 2026", ["Batch-2", "Batch-10"]],
      ["DSA [Batch-1]", ["DSA [Batch-1]"]],
    ]);
  });

  it("keeps a course whose brackets are part of its name", () => {
    expect(groups("Full Stack (MERN)", "Python")).toEqual([
      ["Full Stack (MERN)", ["Full Stack (MERN)"]],
      ["Python", ["Python"]],
    ]);
  });

  it("does not guess when two courses have the same title", () => {
    expect(groups("Web (Batch-1)", "Web (Batch-1)")).toEqual([
      ["Web (Batch-1)", ["Web (Batch-1)"]],
      ["Web (Batch-1)", ["Web (Batch-1)"]],
    ]);
  });
});
