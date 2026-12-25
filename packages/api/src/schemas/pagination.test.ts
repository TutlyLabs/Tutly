import { describe, expect, it } from "vitest";

import { cursorSchema, paginationSchema, toCursorPage, toPage } from "./common";

const rows = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ id: `row-${index + 1}` }));

describe("pagination contract", () => {
  it("rejects pages over the maximum size", () => {
    expect(paginationSchema.safeParse({ limit: 101 }).success).toBe(false);
    expect(cursorSchema.safeParse({ limit: 101 }).success).toBe(false);
  });

  it("counts a partly filled last page", () => {
    expect(toPage(rows(1), 21, { page: 3, limit: 10 })).toMatchObject({
      total: 21,
      totalPages: 3,
    });
  });

  it("points the cursor at the last returned row while more remain", () => {
    expect(toCursorPage(rows(4), 3)).toEqual({
      items: rows(3),
      nextCursor: "row-3",
    });
  });

  it.each([0, 2, 3])("ends after %i rows on a page of three", (count) => {
    expect(toCursorPage(rows(count), 3)).toEqual({
      items: rows(count),
      nextCursor: null,
    });
  });
});
