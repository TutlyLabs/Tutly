"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";

import { SearchBox } from "@/components/teach/SearchBox";
import { Button } from "@tutly/ui/button";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { cn } from "@tutly/utils";
import { formatMark } from "@tutly/utils/papers";

import type { ResultRow, Results } from "./results";
import { partPoints, shortName } from "./results";

const FIRST = 12;
/** More columns than this have no room beside a name. */
const MOST_PARTS = 4;

function StudentRow({
  row,
  cells,
  columns,
  onOpen,
}: {
  row: ResultRow;
  cells: { name: string; points: number | null }[];
  columns: string;
  onOpen: () => void;
}) {
  const { name, rollNumber, image, username, stand, total, late } = row;
  const isAbsent = stand === "absent";
  return (
    <li
      style={{ "--columns": columns } as React.CSSProperties}
      className="relative grid min-h-15 grid-cols-[minmax(0,1fr)_auto_1.25rem] items-center gap-x-3 gap-y-1.5 py-2 text-right [contain-intrinsic-size:auto_3.75rem] [content-visibility:auto] max-md:py-3 md:grid-cols-(--columns) md:gap-3.5"
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 cursor-pointer items-center gap-3 text-left leading-[1.3] after:absolute after:inset-0"
      >
        <PersonAvatar accountId={username} src={image} size={36} />
        <span className="min-w-0">
          <span
            className={cn(
              "block truncate text-[0.9375rem] tracking-[-0.01em]",
              isAbsent ? "text-muted-foreground font-medium" : "font-semibold",
            )}
          >
            {name}
          </span>
          <span className="text-muted-foreground block truncate text-[0.84375rem]">
            {rollNumber}
          </span>
        </span>
      </button>
      {isAbsent || stand === "writing" ? (
        <span
          className="text-muted-foreground text-[0.90625rem]"
          style={{ gridColumnEnd: -2, gridColumnStart: 2 }}
        >
          {isAbsent ? "Was not there" : "Is writing"}
        </span>
      ) : (
        <>
          {cells.map(({ name: part, points }) => (
            <span
              key={part}
              className="text-muted-foreground text-[0.9375rem] tabular-nums max-md:hidden"
            >
              {points === null ? "" : formatMark(points)}
            </span>
          ))}
          <span>
            <b className="block text-[1.0625rem] font-[650] tracking-[-0.02em] tabular-nums">
              {total === null ? "" : formatMark(total)}
            </b>
            {late === "undecided" ? (
              <span className="text-[0.84375rem] font-semibold">Decide</span>
            ) : (
              total === null && (
                <span className="text-[0.84375rem] font-semibold">To read</span>
              )
            )}
          </span>
        </>
      )}
      <ChevronRight
        aria-hidden
        className="text-muted-foreground size-4.5 justify-self-end"
      />
      {!isAbsent && stand !== "writing" && cells.length > 0 && (
        <dl className="col-span-3 flex gap-4 text-left md:hidden">
          {cells.map(({ name: part, points }) => (
            <div key={part} className="min-w-0 flex-1 leading-[1.35]">
              <dt className="text-muted-foreground truncate text-[0.8125rem]">
                {part}
              </dt>
              <dd className="text-[0.90625rem]">
                {points === null ? "–" : formatMark(points)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}

/** Everybody in the order of the roll numbers, with the marks of each part. */
export function StudentTable({
  results,
  onOpen,
}: {
  results: Results;
  onOpen: (username: string) => void;
}) {
  const { rows, questions, parts, max } = results;
  const [isAll, setIsAll] = useState(false);
  const [search, setSearch] = useState("");
  const wanted = useDeferredValue(search);
  const found = useMemo(() => {
    const words = wanted.toLowerCase().split(/\s+/).filter(Boolean);
    return rows.filter(({ name, username, rollNumber }) => {
      const all = `${name} ${username} ${rollNumber}`.toLowerCase();
      return words.every((word) => all.includes(word));
    });
  }, [rows, wanted]);
  const names =
    parts.length > 1 && parts.length <= MOST_PARTS
      ? parts.map((title, index) => shortName(title, index))
      : [];
  const columns = `minmax(0,1fr) ${names.map((name) => `minmax(3.25rem,${Math.max(3.25, name.length * 0.52)}rem)`).join(" ")} 4rem 1.25rem`;
  const shown = isAll ? found : found.slice(0, FIRST);
  return (
    <>
      {rows.length > FIRST && (
        <SearchBox
          value={search}
          onChange={setSearch}
          label="Name or roll number"
          className="mb-3 h-9.5 md:w-60"
        />
      )}
      <div
        aria-hidden
        style={{ gridTemplateColumns: columns }}
        className="text-muted-foreground hidden gap-3.5 pb-1.5 text-right text-[0.84375rem] md:grid"
      >
        <span className="text-left">Roll number</span>
        {names.map((name) => (
          <span key={name}>{name}</span>
        ))}
        <span>of {formatMark(max)}</span>
        <span />
      </div>
      <ul className="border-line divide-line divide-y border-t">
        {shown.map((row) => (
          <StudentRow
            key={row.username}
            row={row}
            columns={columns}
            cells={names.map((name, part) => ({
              name,
              points: partPoints(row, questions, part),
            }))}
            onOpen={() => onOpen(row.username)}
          />
        ))}
      </ul>
      {found.length === 0 && (
        <p className="text-muted-foreground py-6">
          Nobody has this name or number here.
        </p>
      )}
      {found.length > shown.length && (
        <Button
          variant="secondary"
          className="mt-4 w-full"
          onClick={() => setIsAll(true)}
        >
          Show all {found.length.toLocaleString("en-IN")}
        </Button>
      )}
    </>
  );
}
