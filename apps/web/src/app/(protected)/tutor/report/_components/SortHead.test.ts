import { expect, it } from "vitest";

import { nextSort } from "./SortHead";

it("goes from the lowest to the highest and back to the names", () => {
  const lowest = nextSort(undefined, "MARKS");
  expect(lowest).toEqual({ by: "MARKS", highestFirst: false });
  const highest = nextSort(lowest, "MARKS");
  expect(highest).toEqual({ by: "MARKS", highestFirst: true });
  expect(nextSort(highest, "MARKS")).toBeUndefined();
  expect(nextSort(highest, "LAST_HERE")).toEqual({
    by: "LAST_HERE",
    highestFirst: false,
  });
});
