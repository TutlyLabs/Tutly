"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@tutly/utils";

import { Button } from "./button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select";

/** Page numbers around the current one; `null` marks a gap. */
export function pageWindow(page: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, null, pages];
  if (page >= pages - 3) {
    return [1, null, pages - 4, pages - 3, pages - 2, pages - 1, pages];
  }
  return [1, null, page - 1, page, page + 1, null, pages];
}

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizes = [10, 20, 50, 100],
  className,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizes?: number[];
  className?: string;
}) {
  const sizeLabel = React.useId();
  if (total === 0) return null;

  const pages = Math.ceil(total / pageSize);
  const current = Math.min(Math.max(1, page), pages);

  return (
    <nav
      aria-label="Pages"
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-6 gap-y-3",
        className,
      )}
    >
      <p className="text-muted-foreground text-small tabular-nums">
        <span className="text-foreground font-medium">
          {(current - 1) * pageSize + 1} to{" "}
          {Math.min(current * pageSize, total)}
        </span>{" "}
        of {total}
      </p>

      <div className="flex items-center gap-4">
        {onPageSizeChange && total > pageSizes[0]! && (
          <div className="text-muted-foreground text-small hidden items-center gap-2 sm:flex">
            <span id={sizeLabel}>Per page</span>
            <Select
              value={String(pageSize)}
              onValueChange={(size) => onPageSizeChange(Number(size))}
            >
              <SelectTrigger
                size="sm"
                aria-labelledby={sizeLabel}
                className="text-foreground w-20"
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
          <div className="flex items-center gap-1">
            <Button
              variant="secondary"
              size="icon"
              aria-label="Previous page"
              disabled={current === 1}
              onClick={() => onPageChange(current - 1)}
            >
              <ChevronLeft />
            </Button>
            <span className="text-small px-2 tabular-nums sm:hidden">
              {current} of {pages}
            </span>
            <span className="hidden items-center gap-1 sm:flex">
              {pageWindow(current, pages).map((n, i) =>
                n === null ? (
                  <span
                    key={`gap-${i}`}
                    className="text-muted-foreground w-6 text-center"
                  >
                    …
                  </span>
                ) : (
                  <Button
                    key={n}
                    variant={n === current ? "default" : "ghost"}
                    aria-label={`Page ${n}`}
                    aria-current={n === current ? "page" : undefined}
                    onClick={() => onPageChange(n)}
                    className="min-w-(--control-h) px-2 tabular-nums"
                  >
                    {n}
                  </Button>
                ),
              )}
            </span>
            <Button
              variant="secondary"
              size="icon"
              aria-label="Next page"
              disabled={current === pages}
              onClick={() => onPageChange(current + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        )}
      </div>
    </nav>
  );
}
