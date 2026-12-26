import { describe, expect, it } from "vitest";

import { splitEvenly } from "./split-evenly";

const names = (count: number) =>
  Array.from({ length: count }, (_, index) => `s${index}`);
/** How many each mentor has afterwards. */
const totals = (count: number, ...students: number[]) =>
  splitEvenly(
    names(count),
    students.map((n, index) => ({ username: `m${index}`, students: n })),
  ).map((group) => group.students + group.usernames.length);

describe("splitting students between mentors", () => {
  it("makes the groups as even as possible", () => {
    // Somebody has to have one more: the first of them.
    expect(totals(12, 133, 134, 131, 135)).toEqual([137, 136, 136, 136]);
  });

  it("gives nobody to a mentor who has more than the others", () => {
    expect(totals(3, 0, 10)).toEqual([3, 10]);
  });

  it("gives everybody away once", () => {
    const groups = splitEvenly(names(7), [
      { username: "a", students: 1 },
      { username: "b", students: 1 },
    ]);
    expect(groups.flatMap((group) => group.usernames).sort()).toEqual(names(7));
  });

  it("has nothing to give without a mentor", () => {
    expect(splitEvenly(names(3), [])).toEqual([]);
  });
});
