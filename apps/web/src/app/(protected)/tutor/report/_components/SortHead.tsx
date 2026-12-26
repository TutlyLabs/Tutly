import { ArrowDown, ArrowUp, ChevronDown } from "lucide-react";

import type { RouterInputs } from "@/trpc/react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { cn } from "@tutly/utils";

export type Sort = NonNullable<RouterInputs["reports"]["students"]["sort"]>;
export type SortBy = Sort["by"];

const NAMES: Record<SortBy, string> = {
  ATTENDANCE: "Attendance",
  HANDED_IN: "Handed in",
  MARKS: "Marks",
  LAST_HERE: "Last here",
};
export const SORTS = Object.keys(NAMES) as SortBy[];

/** Who needs help is first, then the other way round, then the names again. */
export const nextSort = (now: Sort | undefined, by: SortBy) =>
  now?.by !== by
    ? { by, highestFirst: false }
    : now.highestFirst
      ? undefined
      : { by, highestFirst: true };

const BUTTON =
  "hover:text-foreground relative inline-flex cursor-pointer items-center gap-1 transition-colors duration-150 after:absolute after:-inset-x-2 after:-inset-y-3";

export function SortHead({
  by,
  sort,
  isShown,
  onSort,
}: {
  by: SortBy;
  sort: Sort | undefined;
  /** Where there is room for only one number, it chooses which. */
  isShown: boolean;
  onSort: (by: SortBy) => void;
}) {
  const own = sort?.by === by ? sort : undefined;
  return (
    <span
      role="columnheader"
      aria-sort={own ? (own.highestFirst ? "descending" : "ascending") : "none"}
      className={cn(!isShown && "max-lg:hidden")}
    >
      <button
        type="button"
        onClick={() => onSort(by)}
        className={cn(BUTTON, "max-lg:hidden", own && "text-foreground")}
      >
        {NAMES[by]}
        <Arrow sort={own} />
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(BUTTON, "lg:hidden", own && "text-foreground")}
        >
          {NAMES[by]}
          {own ? (
            <Arrow sort={own} />
          ) : (
            <ChevronDown className="size-3.5" aria-hidden />
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {SORTS.map((name) => (
            <DropdownMenuItem
              key={name}
              onSelect={() => onSort(name)}
              className={cn(name === by && "font-medium")}
            >
              {NAMES[name]}
              {name === by && <Arrow sort={own} />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}

const Arrow = ({ sort }: { sort: Sort | undefined }) => {
  if (!sort) return null;
  const Icon = sort.highestFirst ? ArrowDown : ArrowUp;
  return <Icon className="size-3.5" aria-hidden />;
};
