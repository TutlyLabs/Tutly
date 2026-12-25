"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarDays, Check, Plus } from "lucide-react";

import { classHref } from "@/components/learn/ClassRow";
import { capital, dayName } from "@/lib/when";
import type { RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Parts } from "@tutly/ui/parts";
import { RowMark, Rows } from "@tutly/ui/row";
import { classTitle, numberInTitle } from "@tutly/utils/titles";

export type TaughtClass = RouterOutputs["home"]["teaching"]["classes"][number];

const FIRST = 6;
const GRID =
  "grid grid-cols-[2.5rem_repeat(3,minmax(0,1fr))] items-center gap-x-3.5 md:grid-cols-[2.5rem_minmax(0,1fr)_repeat(3,5.75rem)]";
const COLUMNS = ["Recording", "Attendance", "Assignment"];

export function RecentClasses({
  classes,
  labels,
  onNewWork,
}: {
  classes: TaughtClass[];
  /** Batch or course by its id, when more than one is shown. */
  labels: Map<string, string> | null;
  onNewWork: (classId: string) => void;
}) {
  const [all, setAll] = useState(false);
  return (
    <section>
      <div className={`${GRID} mb-1`}>
        <h2 className="text-section col-span-full md:col-span-2">
          Recent classes
        </h2>
        {COLUMNS.map((name) => (
          <span
            key={name}
            aria-hidden
            className="text-muted-foreground hidden text-center text-[0.84375rem] md:block"
          >
            {name}
          </span>
        ))}
      </div>
      <Rows>
        {classes.slice(0, all ? undefined : FIRST).map((item) => (
          <ClassLine
            key={item.id}
            item={item}
            label={labels?.get(item.courseId)}
            onNewWork={() => onNewWork(item.id)}
          />
        ))}
      </Rows>
      {!all && classes.length > FIRST && (
        <Button
          variant="secondary"
          className="mt-3.5 w-full"
          onClick={() => setAll(true)}
        >
          Show all {classes.length}
        </Button>
      )}
    </section>
  );
}

function ClassLine({
  item,
  label,
  onNewWork,
}: {
  item: TaughtClass;
  label?: string;
  onNewWork: () => void;
}) {
  const { id, courseId, title, heldAt } = item;
  const number = numberInTitle(title) ?? item.number;
  const named = numberInTitle(title) === null;
  const page = classHref(courseId, id);
  const spoken = [classTitle(title), label].filter(Boolean).join(", ");
  return (
    <li className={`${GRID} gap-y-2 py-3.25`}>
      <RowMark className="max-md:self-start">
        {number ?? <CalendarDays aria-hidden />}
      </RowMark>
      <div className="min-w-0 max-md:col-span-3">
        <Link
          href={page}
          aria-label={spoken}
          className="text-item block truncate underline-offset-4 hover:underline"
        >
          {named ? title : (label ?? classTitle(title))}
        </Link>
        <Parts className="text-muted-foreground text-small">
          {named && label}
          {capital(dayName(heldAt))}
        </Parts>
      </div>
      <Cell name="Recording" there={item.hasRecording} first>
        <AddButton href={page} label={`Add the recording of ${spoken}`} />
      </Cell>
      <Cell name="Attendance" there={item.hasAttendance}>
        <AddButton
          href={`/tutor/attendance?courseId=${courseId}&classId=${id}`}
          label={`Add the attendance of ${spoken}`}
        />
      </Cell>
      {/* Every class needs the other two, an assignment is a choice. */}
      <Cell name="Assignment" there={item.hasAssignment}>
        <button
          type="button"
          onClick={onNewWork}
          aria-label={`Add an assignment to ${spoken}`}
          className="text-muted-foreground hover:bg-soft hover:text-foreground relative grid size-8.5 cursor-pointer place-items-center rounded-full transition-colors duration-150 after:absolute after:-inset-1.5 max-md:-ml-2"
        >
          <Plus className="size-4.5" aria-hidden />
        </button>
      </Cell>
    </li>
  );
}

function Cell({
  name,
  there,
  first,
  children,
}: {
  name: string;
  there: boolean;
  first?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`flex flex-col gap-1 md:items-center ${first ? "max-md:col-start-2" : ""}`}
    >
      <span className="text-muted-foreground text-[0.8125rem] md:sr-only">
        {name}
      </span>
      <div className="flex min-h-8.5 items-center">
        {there ? (
          <>
            <Check className="text-muted-foreground size-4.5" aria-hidden />
            <span className="sr-only">is there</span>
          </>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

function AddButton({ href, label }: { href: string; label: string }) {
  return (
    <Button asChild variant="secondary" size="sm">
      <Link href={href} aria-label={label}>
        Add
      </Link>
    </Button>
  );
}
