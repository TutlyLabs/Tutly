"use client";

import * as React from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";

import { cn } from "@tutly/utils";

import { Button } from "./button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select";
import { Skeleton } from "./skeleton";

export const PAGE_SIZES = [10, 20, 50, 100];

/** Page numbers around the current one; `null` marks a gap. */
export function pageWindow(page: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const near = [page - 1, page, page + 1].filter((n) => n > 1 && n < pages);
  if (page <= 3) near.splice(0, near.length, 2, 3, 4);
  if (page >= pages - 2)
    near.splice(0, near.length, pages - 3, pages - 2, pages - 1);
  return [
    1,
    ...(near[0]! > 2 ? [null] : []),
    ...near,
    ...(near[near.length - 1]! < pages - 1 ? [null] : []),
    pages,
  ];
}

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizes = PAGE_SIZES,
  noun = ["item", "items"],
  className,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizes?: number[];
  noun?: [one: string, many: string];
  className?: string;
}) {
  if (total === 0) return null;

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  const from = (current - 1) * pageSize + 1;
  const to = Math.min(current * pageSize, total);
  const step = (
    label: string,
    target: number,
    disabled: boolean,
    Icon: typeof ChevronLeft,
  ) => (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      disabled={disabled}
      onClick={() => onPageChange(target)}
    >
      <Icon />
    </Button>
  );

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-6 gap-y-3",
        className,
      )}
    >
      <p className="text-muted-foreground text-[13px]" role="status">
        <span className="text-foreground font-medium">
          {from}–{to}
        </span>{" "}
        of {total.toLocaleString()} {total === 1 ? noun[0] : noun[1]}
      </p>

      <div className="flex items-center gap-4">
        {onPageSizeChange && total > pageSizes[0]! && (
          <div className="text-muted-foreground hidden items-center gap-2 text-[13px] sm:flex">
            <span id="rows-per-page">Per page</span>
            <Select
              value={String(pageSize)}
              onValueChange={(size) => onPageSizeChange(Number(size))}
            >
              <SelectTrigger
                size="sm"
                aria-labelledby="rows-per-page"
                className="text-foreground w-[70px] rounded-lg"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {pageSizes.map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {pages > 1 && (
          <div className="flex items-center gap-0.5">
            {step("First page", 1, current === 1, ChevronsLeft)}
            {step("Previous page", current - 1, current === 1, ChevronLeft)}
            <span className="text-foreground px-2 text-[13px] font-medium sm:hidden">
              {current} / {pages}
            </span>
            <span className="hidden items-center gap-0.5 sm:flex">
              {pageWindow(current, pages).map((n, i) =>
                n === null ? (
                  <span
                    key={`gap-${i}`}
                    className="text-muted-foreground w-6 text-center text-[13px]"
                  >
                    …
                  </span>
                ) : (
                  <Button
                    key={n}
                    variant={n === current ? "soft" : "ghost"}
                    size="sm"
                    aria-label={`Page ${n}`}
                    aria-current={n === current ? "page" : undefined}
                    onClick={() => onPageChange(n)}
                    className="min-w-8 px-2"
                  >
                    {n}
                  </Button>
                ),
              )}
            </span>
            {step("Next page", current + 1, current === pages, ChevronRight)}
            {step("Last page", pages, current === pages, ChevronsRight)}
          </div>
        )}
      </div>
    </nav>
  );
}

export function PaginationSkeleton() {
  return (
    <div className="flex h-8 items-center justify-between">
      <Skeleton className="h-3 w-32" />
      <Skeleton className="h-8 w-40 rounded-lg sm:w-72" />
    </div>
  );
}
