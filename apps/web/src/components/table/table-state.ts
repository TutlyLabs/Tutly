import type { SortDirection } from "@tutly/ui/data-table";

import type { FilterCondition, FilterOperator } from "./types";

export interface TableState {
  search: string;
  page: number;
  limit: number;
  sort: { id: string; direction: SortDirection } | null;
  filters: FilterCondition[];
  view: "table" | "grid";
}

export type TableParams = Record<string, string | null>;

const OPERATORS: FilterOperator[] = [
  "contains",
  "equals",
  "startsWith",
  "endsWith",
  "greaterThan",
  "lessThan",
];

const positive = (value: string | null, fallback: number) => {
  const parsed = Number.parseInt(value ?? "", 10);
  return parsed > 0 ? parsed : fallback;
};

export function parseFilters(value: string | null): FilterCondition[] {
  return (value ?? "").split(",").flatMap((entry) => {
    const [column, operator, ...rest] = entry.split(":");
    const text = rest.join(":");
    return column && text && OPERATORS.includes(operator as FilterOperator)
      ? [{ column, operator: operator as FilterOperator, value: text }]
      : [];
  });
}

export const serializeFilters = (filters: FilterCondition[]) =>
  filters.map((f) => `${f.column}:${f.operator}:${f.value}`).join(",") || null;

export function readTableState(
  params: URLSearchParams,
  defaults: { limit: number; view: "table" | "grid" },
): TableState {
  const sort = params.get("sort");
  return {
    search: params.get("search") ?? "",
    page: positive(params.get("page"), 1),
    limit: Math.min(100, positive(params.get("limit"), defaults.limit)),
    sort: sort
      ? {
          id: sort,
          direction: params.get("direction") === "desc" ? "desc" : "asc",
        }
      : null,
    filters: parseFilters(params.get("filter")),
    view: params.get("view") === "grid" ? "grid" : defaults.view,
  };
}

/** Anything that changes which rows match sends the person back to page one. */
export function nextSearch(current: string, changes: TableParams) {
  const params = new URLSearchParams(current);
  const resets = Object.keys(changes).some(
    (key) => key !== "page" && key !== "view",
  );
  if (resets && !("page" in changes)) params.delete("page");
  for (const [key, value] of Object.entries(changes)) {
    if (value === null || value === "") params.delete(key);
    else params.set(key, value);
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

const compare = (a: unknown, b: unknown) => {
  if (a === b) return 0;
  if (a === null || a === undefined || a === "") return 1;
  if (b === null || b === undefined || b === "") return -1;
  if (typeof a === "string" && typeof b === "string") return a.localeCompare(b);
  return a > b ? 1 : -1;
};

const matches = (
  value: unknown,
  { operator, value: wanted }: FilterCondition,
) => {
  if (value === null || value === undefined) return false;
  const text = String(value).toLowerCase();
  const term = wanted.toLowerCase();
  switch (operator) {
    case "contains":
      return text.includes(term);
    case "equals":
      return text === term;
    case "startsWith":
      return text.startsWith(term);
    case "endsWith":
      return text.endsWith(term);
    case "greaterThan":
      return Number(value) > Number(wanted);
    case "lessThan":
      return Number(value) < Number(wanted);
  }
};

export function queryRows<Row extends Record<string, any>>(
  rows: Row[],
  state: TableState,
  searchKeys: string[],
) {
  const term = state.search.trim().toLowerCase();
  const found = rows.filter(
    (row) =>
      (!term ||
        searchKeys.some((key) =>
          String(row[key] ?? "")
            .toLowerCase()
            .includes(term),
        )) &&
      state.filters.every((filter) => matches(row[filter.column], filter)),
  );
  const { sort } = state;
  if (sort) {
    const sign = sort.direction === "asc" ? 1 : -1;
    found.sort((a, b) => sign * compare(a[sort.id], b[sort.id]));
  }
  const pages = Math.max(1, Math.ceil(found.length / state.limit));
  const page = Math.min(state.page, pages);
  return {
    total: found.length,
    page,
    rows: found.slice((page - 1) * state.limit, page * state.limit),
  };
}
