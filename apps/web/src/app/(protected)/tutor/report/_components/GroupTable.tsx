import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { Progress } from "@tutly/ui/progress";
import { cn } from "@tutly/utils";

const GRID =
  "grid items-center gap-x-4 grid-cols-[1.3fr_1fr_1fr] md:grid-cols-[minmax(0,1fr)_10rem_7rem_7rem_1rem]";
const NAMES = ["Attendance", "Handed in", "To mark"];

export interface GroupNumbers {
  attendance: number | null;
  handedIn: number | null;
  toMark: number;
}

/** Parts of a whole with the same three numbers, by name and never by result. */
export function GroupTable({
  label,
  first,
  children,
}: {
  label: string;
  /** Above the names. */
  first: string;
  children: React.ReactNode;
}) {
  return (
    <div role="table" aria-label={label}>
      <div
        role="row"
        className={cn(
          GRID,
          "text-muted-foreground border-line border-b pb-2 text-[0.8125rem] max-md:sr-only",
        )}
      >
        {[first, ...NAMES].map((name) => (
          <span key={name} role="columnheader">
            {name}
          </span>
        ))}
      </div>
      {children}
    </div>
  );
}

export function GroupRow({
  lead,
  title,
  detail,
  href,
  numbers: { attendance, handedIn, toMark },
}: {
  lead: React.ReactNode;
  title: string;
  detail: string;
  /** Without one there is nothing behind it. */
  href?: string;
  numbers: GroupNumbers;
}) {
  const className = cn(
    GRID,
    "border-line gap-y-2.5 border-b py-3 last:border-b-0",
  );
  const cells = (
    <>
      <span
        role="cell"
        className="flex min-w-0 items-center gap-3.5 max-md:col-span-3"
      >
        {lead}
        <span className="min-w-0">
          <span className="text-item line-clamp-2 underline-offset-4 group-hover:underline">
            {title}
          </span>
          <span className="text-muted-foreground text-small block truncate">
            {detail}
          </span>
        </span>
      </span>
      <Cell name="Attendance">
        {attendance !== null && (
          <>
            <b className="mb-1.5 block text-[0.9375rem] leading-tight font-semibold">
              {attendance}%
            </b>
            <Progress
              value={attendance}
              max={100}
              label={`${title}: attendance`}
            />
          </>
        )}
      </Cell>
      <Cell name="Handed in">
        {handedIn !== null && <b className="font-semibold">{handedIn}%</b>}
      </Cell>
      <Cell name="To mark">
        <b className="font-semibold">{toMark}</b>
      </Cell>
      {href && (
        <ChevronRight
          aria-hidden
          className="text-muted-foreground size-4.25 max-md:hidden"
        />
      )}
    </>
  );
  return href ? (
    <Link role="row" href={href} className={cn("group", className)}>
      {cells}
    </Link>
  ) : (
    <div role="row" className={className}>
      {cells}
    </div>
  );
}

const Cell = ({
  name,
  children,
}: {
  name: string;
  children: React.ReactNode;
}) => (
  <span role="cell" className="min-w-0 max-md:self-start">
    <span
      aria-hidden
      className="text-muted-foreground block pb-0.5 text-[0.8125rem] md:hidden"
    >
      {name}
    </span>
    {children}
  </span>
);
