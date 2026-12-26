import { expect, it } from "vitest";

import { batchRows } from "./batch-rows";

const work = (courseId: string, ...items: [title: string, number: number][]) =>
  items.map(([title, classNumber]) => ({
    id: `${courseId}-${title}`,
    title,
    courseId,
    classNumber,
    tests: 0,
    mode: "SANDBOX" as const,
  }));

const table = (rows: ReturnType<typeof batchRows>) =>
  rows.map(({ title, inBatch }) => [title, ...inBatch.map((item) => !!item)]);

it("puts the same assignment of two batches in one row", () => {
  const rows = batchRows(
    [...work("a", ["8", 14], ["7", 13], ["6", 12]), ...work("b", ["6", 12])],
    ["a", "b"],
  );
  expect(table(rows)).toEqual([
    ["8", true, false],
    ["7", true, false],
    ["6", true, true],
  ]);
});

it("keeps what only the second batch has where it belongs", () => {
  const rows = batchRows(
    [
      ...work("a", ["8", 14], ["6", 12]),
      ...work("b", ["9", 15], ["8", 14], ["extra", 13], ["6", 12]),
    ],
    ["a", "b"],
  );
  expect(table(rows)).toEqual([
    ["9", false, true],
    ["8", true, true],
    ["extra", false, true],
    ["6", true, true],
  ]);
});

it("counts two with the same title in one class as two", () => {
  const twice = work("a", ["Homework", 1]);
  const rows = batchRows(
    [...twice, { ...twice[0]!, id: "second" }, ...work("b", ["Homework", 1])],
    ["a", "b"],
  );
  expect(table(rows)).toEqual([
    ["Homework", true, true],
    ["Homework", true, false],
  ]);
});
