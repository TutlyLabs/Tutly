import { expect, it } from "vitest";

import { copiesOf, isThere } from "./choice";

const classes = (course: string, ...numbers: (number | null)[]) =>
  numbers.map((number) => ({
    id: `${course}-${number}`,
    title: `session-${number}`,
    number,
  }));
const there = { id: "x", class: null };
const target = (courseId: string, alreadyThere: typeof there | null) => ({
  courseId,
  suggestedClassId: null,
  alreadyThere,
});

const into = [
  { id: "b2", classes: classes("b2", 13, 14) },
  { id: "b3", classes: classes("b3", 14, null) },
];

it("takes the class with the same number in every other batch", () => {
  const assignments = [
    { id: "a", into: [target("b2", null), target("b3", null)] },
    { id: "b", into: [target("b2", null), target("b3", null)] },
    { id: "c", into: [target("b2", null), target("b3", null)] },
  ];
  const chosen = new Map([
    ["a", "b2-14"],
    ["b", "b2-13"],
    ["c", null],
  ]);
  expect(copiesOf({ into, assignments }, chosen)).toEqual([
    {
      courseId: "b2",
      assignments: [
        { id: "a", classId: "b2-14" },
        { id: "b", classId: "b2-13" },
        { id: "c", classId: null },
      ],
    },
    {
      courseId: "b3",
      assignments: [
        { id: "a", classId: "b3-14" },
        { id: "b", classId: null },
        { id: "c", classId: null },
      ],
    },
  ]);
});

it("leaves out what a batch has already", () => {
  const half = { id: "a", into: [target("b2", there), target("b3", null)] };
  expect(isThere(half)).toBe(false);
  const all = { into, assignments: [half] };
  expect(copiesOf(all, new Map([["a", "b2-14"]]))).toEqual([
    { courseId: "b3", assignments: [{ id: "a", classId: "b3-14" }] },
  ]);
  expect(copiesOf(all, new Map())).toEqual([]);
});
