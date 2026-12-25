"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";

import { cn } from "@tutly/utils";

import { SkeletonLine } from "./skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./table";

export type SortDirection = "asc" | "desc";

export interface DataColumn<Row> {
  id: string;
  header: string;
  cell: (row: Row) => React.ReactNode;
  sortable?: boolean;
  align?: "left" | "right";
  /** Hides the header text but keeps it for screen readers. */
  headerHidden?: boolean;
  className?: string;
  skeleton?: React.ReactNode;
}

export interface DataTableProps<Row> {
  label: string;
  columns: DataColumn<Row>[];
  rows: Row[] | undefined;
  rowKey: (row: Row) => string;
  /** Row layout below the `md` breakpoint. */
  renderCard: (row: Row) => React.ReactNode;
  cardSkeleton?: React.ReactNode;
  sort?: { id: string; direction: SortDirection } | null;
  onSort?: (id: string, direction: SortDirection) => void;
  /** A newer page is on its way; the current rows stay readable meanwhile. */
  fetching?: boolean;
  skeletonRows?: number;
  /** Replaces the whole table, headers included, when there are no rows. */
  empty: React.ReactNode;
  className?: string;
}

export function DataTable<Row>({
  label,
  columns,
  rows,
  rowKey,
  renderCard,
  cardSkeleton,
  sort,
  onSort,
  fetching,
  skeletonRows = 10,
  empty,
  className,
}: DataTableProps<Row>) {
  const loading = rows === undefined;

  if (rows?.length === 0) {
    return (
      <div className={cn("bg-card rounded-2xl border", className)}>{empty}</div>
    );
  }

  const placeholders = Array.from({ length: skeletonRows }, (_, i) => i);

  return (
    <div
      aria-busy={loading || fetching}
      className={cn(
        "bg-card overflow-hidden rounded-2xl border transition-opacity duration-200",
        fetching && !loading && "opacity-60",
        className,
      )}
    >
      <ul className="divide-y md:hidden" aria-label={label}>
        {loading
          ? placeholders.map((i) => (
              <li key={i} className="px-4 py-3.5">
                {cardSkeleton ?? <SkeletonLine className="w-2/3" />}
              </li>
            ))
          : rows.map((row) => (
              <li key={rowKey(row)} className="px-4 py-3.5">
                {renderCard(row)}
              </li>
            ))}
      </ul>

      <div className="hidden md:block">
        <Table aria-label={label}>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {columns.map((column) => {
                const active = sort?.id === column.id ? sort.direction : null;
                const Icon =
                  active === "asc"
                    ? ArrowUp
                    : active === "desc"
                      ? ArrowDown
                      : ChevronsUpDown;
                return (
                  <TableHead
                    key={column.id}
                    aria-sort={
                      active
                        ? active === "asc"
                          ? "ascending"
                          : "descending"
                        : undefined
                    }
                    className={cn(
                      "bg-well text-muted-foreground h-10 px-4 text-[13px] first:pl-5 last:pr-5",
                      column.align === "right" && "text-right",
                      column.className,
                    )}
                  >
                    {column.sortable && onSort ? (
                      <button
                        type="button"
                        onClick={() =>
                          onSort(column.id, active === "asc" ? "desc" : "asc")
                        }
                        className={cn(
                          "hover:text-foreground focus-visible:ring-ring -mx-1.5 inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-1.5 outline-none focus-visible:ring-2",
                          active && "text-foreground",
                        )}
                      >
                        {column.header}
                        <Icon
                          aria-hidden
                          className={cn("size-3.5", !active && "opacity-50")}
                        />
                      </button>
                    ) : (
                      <span className={cn(column.headerHidden && "sr-only")}>
                        {column.header}
                      </span>
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {(loading ? placeholders : rows).map((item) => (
              <TableRow
                key={loading ? (item as number) : rowKey(item as Row)}
                className="hover:bg-well h-[60px]"
              >
                {columns.map((column) => (
                  <TableCell
                    key={column.id}
                    className={cn(
                      "px-4 py-2 first:pl-5 last:pr-5",
                      column.align === "right" && "text-right",
                      column.className,
                    )}
                  >
                    {loading
                      ? (column.skeleton ?? <SkeletonLine className="w-24" />)
                      : column.cell(item as Row)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
