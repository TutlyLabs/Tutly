import type { CSSProperties } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";

import { ClassMark } from "@/components/learn/ClassMark";
import { plural } from "@/lib/plural";
import { Button } from "@tutly/ui/button";
import { Parts } from "@tutly/ui/parts";
import { Rows } from "@tutly/ui/row";
import { cn } from "@tutly/utils";

import type { BatchRow, StaffWork } from "./batch-rows";

export interface Batch {
  id: string;
  /** "Batch-1", or nothing when there is only one. */
  label?: string;
  students: number;
}

const workHref = (id: string) => `/assignments/detail?id=${id}`;

/** Assignments with a column for each batch: who handed in, or a plus. */
export function WorkTable({
  title,
  aside,
  batches,
  rows,
  shown,
  onShowAll,
  copyHref,
}: {
  title: string;
  aside?: React.ReactNode;
  batches: Batch[];
  rows: BatchRow[];
  /** How many stand there before "Show all". */
  shown: number;
  onShowAll: () => void;
  /** Missing for those who may not copy. */
  copyHref?: (row: BatchRow, batch: Batch) => string;
}) {
  const isSingle = batches.length === 1;
  const columns = cn(
    "grid items-center gap-x-3 md:gap-x-3.5",
    isSingle
      ? "grid-cols-[2.5rem_minmax(0,1fr)_auto] md:grid-cols-[2.5rem_minmax(0,1fr)_6.5rem]"
      : "grid-cols-[2.5rem_minmax(0,1fr)] md:grid-cols-[2.5rem_minmax(0,1fr)_repeat(var(--batches),minmax(4.5rem,6.5rem))]",
  );
  return (
    <section
      data-slot="section"
      style={{ "--batches": batches.length } as CSSProperties}
    >
      <div className={cn(columns, "mb-1 items-baseline")}>
        <div
          className={cn(
            "flex items-baseline gap-x-3.5",
            batches.some(({ label }) => label) ? "col-span-2" : "col-span-full",
            isSingle ? "justify-between" : "max-md:justify-between",
          )}
        >
          <h2 className="text-section">{title}</h2>
          {aside}
        </div>
        {batches.map(
          ({ id, label }) =>
            label && (
              <span
                key={id}
                aria-hidden
                className={cn(
                  "text-muted-foreground truncate text-[0.84375rem]",
                  !isSingle && "max-md:hidden",
                )}
              >
                {label}
              </span>
            ),
        )}
      </div>
      <Rows>
        {rows.slice(0, shown).map((row) => (
          <li key={row.id} data-slot="row" className={cn(columns, "py-3.25")}>
            <ClassMark
              number={row.classNumber}
              className={isSingle ? undefined : "max-md:self-start"}
            />
            <div className="min-w-0">
              <p className="text-item md:truncate">
                <Link
                  href={workHref((row.inBatch.find(Boolean) ?? row).id)}
                  className="underline-offset-4 hover:underline"
                >
                  {row.title}
                </Link>
              </p>
              <Parts className="text-muted-foreground text-small">
                {row.tests > 0
                  ? plural(row.tests, "test")
                  : row.mode === "EXTERNAL_LINK" && "Handed in as a link"}
              </Parts>
            </div>
            <div
              className={cn(
                "contents",
                !isSingle &&
                  "max-md:col-start-2 max-md:mt-2 max-md:grid max-md:grid-cols-2 max-md:gap-y-2",
              )}
            >
              {batches.map((batch, column) => (
                <Cell
                  key={batch.id}
                  row={row}
                  batch={batch}
                  work={row.inBatch[column] ?? null}
                  showsLabel={!isSingle}
                  copyHref={copyHref?.(row, batch)}
                />
              ))}
            </div>
          </li>
        ))}
      </Rows>
      {rows.length > shown && (
        <Button
          variant="secondary"
          className="mt-3.5 w-full"
          onClick={onShowAll}
        >
          Show all {rows.length}
        </Button>
      )}
    </section>
  );
}

function Cell({
  row,
  batch: { label, students },
  work,
  showsLabel,
  copyHref,
}: {
  row: BatchRow;
  batch: Batch;
  work: StaffWork | null;
  /** On a phone, where the columns have no heading. */
  showsLabel: boolean;
  copyHref: string | undefined;
}) {
  return (
    <div className="min-w-0 text-[0.875rem]">
      {showsLabel && (
        <span
          aria-hidden
          className="text-muted-foreground block truncate text-[0.8125rem] md:hidden"
        >
          {label}
        </span>
      )}
      {work ? (
        <Link
          href={workHref(work.id)}
          aria-label={`${label ? `${label}: ` : ""}${work.handedIn} of ${students} handed in ${row.title}`}
          className="text-muted-foreground whitespace-nowrap underline-offset-4 hover:underline"
        >
          <b className="text-foreground text-[0.9375rem] font-semibold">
            {work.handedIn}
          </b>{" "}
          of {students}
        </Link>
      ) : copyHref ? (
        <Link
          href={copyHref}
          title={`Copy into ${label}`}
          aria-label={`Copy ${row.title} into ${label}`}
          className="text-muted-foreground hover:bg-soft hover:text-foreground relative -my-1 -ml-2 grid size-8 place-items-center rounded-full transition-colors duration-150 after:absolute after:-inset-1.5"
        >
          <Plus className="size-4.5" aria-hidden />
        </Link>
      ) : (
        <span className="text-muted-foreground">Not there</span>
      )}
    </div>
  );
}
