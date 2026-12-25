import { describe, expect, it } from "vitest";

import { groupCourses, inTeachingOrder } from "./batches";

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

it("orders classes by day, number and batch, not by the hour", () => {
  const held = (courseId: string, number: number | null, day: string) => ({
    courseId,
    number,
    heldAt: new Date(`2026-12-${day}Z`),
  });
  const labels = new Map([
    ["one", "Batch-1"],
    ["two", "Batch-2"],
  ]);
  const classes = [
    held("two", 51, "19T12:00"),
    held("two", 52, "21T10:00"),
    held("one", 51, "19T06:00"),
    held("one", null, "21T12:00"),
    held("one", 52, "21T06:00"),
  ];
  expect(
    inTeachingOrder(classes, labels).map(({ courseId, number }) => [
      number,
      courseId,
    ]),
  ).toEqual([
    [52, "one"],
    [52, "two"],
    [null, "one"],
    [51, "one"],
    [51, "two"],
  ]);
});
