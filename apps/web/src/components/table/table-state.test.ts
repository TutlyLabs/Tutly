import { describe, expect, it } from "vitest";

import { pageWindow } from "@tutly/ui/pagination";

import {
  nextSearch,
  parseFilters,
  queryRows,
  readTableState,
  serializeFilters,
} from "./table-state";

const defaults = { limit: 10, view: "table" as const };
const read = (search: string) =>
  readTableState(new URLSearchParams(search), defaults);

describe("readTableState", () => {
  it("falls back when the URL holds nonsense", () => {
    expect(read("page=-2&limit=abc&direction=up&view=wall")).toEqual({
      search: "",
      page: 1,
      limit: 10,
      sort: null,
      filters: [],
      view: "table",
    });
    expect(read("limit=5000").limit).toBe(100);
  });

  it("round-trips filters, including values with a colon", () => {
    const filters = parseFilters("name:contains:rao,email:equals:a:b,bad");
    expect(filters).toHaveLength(2);
    expect(filters[1]?.value).toBe("a:b");
    expect(parseFilters(serializeFilters(filters))).toEqual(filters);
  });
});

describe("nextSearch", () => {
  it("returns to page one when the matching rows change", () => {
    expect(nextSearch("?page=4", { search: "rao" })).toBe("?search=rao");
    expect(nextSearch("?page=4&sort=name", { sort: "email" })).toBe(
      "?sort=email",
    );
  });
  it("keeps the page when only the view changes", () => {
    expect(nextSearch("?page=4", { view: "grid" })).toBe("?page=4&view=grid");
  });
  it("drops empty values", () => {
    expect(nextSearch("?search=rao", { search: null })).toBe("");
  });
});

describe("queryRows", () => {
  const rows = Array.from({ length: 23 }, (_, i) => ({
    name: `Person ${String(i).padStart(2, "0")}`,
    points: i % 5 === 0 ? null : i,
  }));

  it("filters, sorts and slices one page", () => {
    const result = queryRows(rows, read("sort=name&direction=desc&page=3"), [
      "name",
    ]);
    expect(result.total).toBe(23);
    expect(result.rows.map((row) => row.name)).toEqual([
      "Person 02",
      "Person 01",
      "Person 00",
    ]);
  });
  it("lands on the last page when the requested one is gone", () => {
    const result = queryRows(rows, read("search=person 1&page=9"), ["name"]);
    expect(result.page).toBe(1);
    expect(result.rows).toHaveLength(10);
  });
});

describe("pageWindow", () => {
  it.each([
    [1, 3, [1, 2, 3]],
    [1, 12, [1, 2, 3, 4, null, 12]],
    [6, 12, [1, null, 5, 6, 7, null, 12]],
    [12, 12, [1, null, 9, 10, 11, 12]],
  ])("page %i of %i", (page, pages, expected) => {
    expect(pageWindow(page, pages)).toEqual(expected);
  });
});
