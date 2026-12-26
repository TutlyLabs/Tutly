import Link from "next/link";
import { Check, Plus } from "lucide-react";

import { classHref } from "@/components/learn/ClassRow";
import { Button } from "@tutly/ui/button";
import { cn } from "@tutly/utils";

const COLUMNS = ["Recording", "Attendance", "Assignment"];

export interface NeedyClass {
  id: string;
  hasRecording: boolean;
  hasAttendance: boolean;
  hasAssignment: boolean;
}

/** The names above the three columns. On a phone each cell has its own. */
export const NeedNames = () =>
  COLUMNS.map((name) => (
    <span
      key={name}
      aria-hidden
      className="text-muted-foreground hidden text-center text-[0.84375rem] md:block"
    >
      {name}
    </span>
  ));

/** Three cells of a grid: a tick for what is there, a way to add the rest. */
export function ClassNeeds({
  item,
  courseId,
  spoken,
  onNewWork,
  onlyMissing,
}: {
  item: NeedyClass;
  courseId: string;
  /** The class in words, for a screen reader. */
  spoken: string;
  onNewWork: () => void;
  /** On a phone only what every class needs and this one lacks. */
  onlyMissing?: boolean;
}) {
  const { id, hasRecording, hasAttendance, hasAssignment } = item;
  return (
    <>
      <Cell
        name="Recording"
        there={hasRecording}
        onlyMissing={onlyMissing}
        className="max-md:col-start-2"
      >
        <AddButton
          href={classHref(courseId, id)}
          label={`Add the recording of ${spoken}`}
        />
      </Cell>
      <Cell
        name="Attendance"
        there={hasAttendance}
        onlyMissing={onlyMissing}
        className={onlyMissing ? "max-md:col-start-2" : undefined}
      >
        <AddButton
          href={`/tutor/attendance?courseId=${courseId}&classId=${id}`}
          label={`Add the attendance of ${spoken}`}
        />
      </Cell>
      {/* Every class needs the other two, an assignment is a choice. */}
      <Cell
        name="Assignment"
        there={hasAssignment}
        className={onlyMissing ? "max-md:hidden" : undefined}
      >
        <button
          type="button"
          onClick={onNewWork}
          aria-label={`Add an assignment to ${spoken}`}
          className="text-muted-foreground hover:bg-soft hover:text-foreground relative grid size-8.5 cursor-pointer place-items-center rounded-full transition-colors duration-150 after:absolute after:-inset-1.5 max-md:-ml-2"
        >
          <Plus className="size-4.5" aria-hidden />
        </button>
      </Cell>
    </>
  );
}

function Cell({
  name,
  there,
  onlyMissing,
  className,
  children,
}: {
  name: string;
  there: boolean;
  onlyMissing?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex md:flex-col md:items-center",
        onlyMissing ? "items-center gap-2.5" : "flex-col gap-1",
        onlyMissing && there && "max-md:hidden",
        className,
      )}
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
