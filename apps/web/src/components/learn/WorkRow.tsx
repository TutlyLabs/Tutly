import Link from "next/link";
import { Check, CircleDashed, CircleDotDashed, Clock } from "lucide-react";

import { dayName, dueWords } from "@/lib/when";
import type { RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Parts } from "@tutly/ui/parts";
import { RowMark } from "@tutly/ui/row";
import { cn } from "@tutly/utils";

import { markWords } from "./ClassRow";
import { SubjectLogo } from "./SubjectLogo";

export type WorkStatus =
  RouterOutputs["studentCourse"]["outline"]["otherWork"][number]["status"];

function StatusIcon({ status }: { status: WorkStatus }) {
  if (status.kind === "waiting") return <Clock />;
  if (status.kind === "marked") return <Check />;
  return status.started ? <CircleDotDashed /> : <CircleDashed />;
}

function statusWords(status: WorkStatus) {
  if (status.kind === "waiting") return "With your mentor";
  if (status.kind === "marked") return markWords(status.score, status.maxScore);
  return status.started ? "Started" : "Not started";
}

export interface WorkRowProps {
  id: string;
  title: string;
  dueDate: Date | null;
  status: WorkStatus;
  classNumber: number | null;
  course: { id: string; title: string };
  /** Of the last run, once there was one. */
  tests?: { passed: number; total: number } | null;
  /** Stands where the due date would be, when there is none. */
  addedAt?: Date;
  /** Names the course, for a student with more than one. */
  showCourse: boolean;
  /** Only the most urgent row of a list has the filled button. */
  primary?: boolean;
}

export function WorkRow({
  id,
  title,
  dueDate,
  status,
  classNumber,
  course,
  tests,
  addedAt,
  showCourse,
  primary,
}: WorkRowProps) {
  const todo = status.kind === "todo";
  const started = status.kind === "todo" && status.started;
  const due = todo && dueDate && dueWords(dueDate);
  const action = !todo ? "Open" : started ? "Continue" : "Start";
  return (
    <li className="grid min-w-0 grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 py-3.25 md:flex md:gap-3.5">
      {showCourse ? (
        <SubjectLogo
          course={course.title}
          className="row-span-2 self-start max-md:!size-10 md:self-center"
        />
      ) : (
        <RowMark className="row-span-2 self-start md:self-center">
          <StatusIcon status={status} />
        </RowMark>
      )}
      <div className="min-w-0 md:flex-1">
        <p className="text-item line-clamp-2">{title}</p>
        <Parts className="text-muted-foreground text-small">
          {showCourse && course.title}
          {classNumber && `Class ${classNumber}`}
          {todo && tests
            ? `${tests.passed} of ${tests.total} tests pass`
            : statusWords(status)}
        </Parts>
      </div>
      {due && dueDate && (
        <time
          dateTime={dueDate.toISOString()}
          className="text-muted-foreground md:text-small col-start-2 mt-0.5 leading-[1.35] max-md:text-[0.84375rem] md:mt-0 md:mr-1.5 md:text-right"
        >
          <b
            className={cn(
              "font-semibold md:block md:text-[0.90625rem]",
              due.urgent ? "text-danger" : "text-foreground",
            )}
          >
            {due.day}
          </b>{" "}
          {due.detail}
        </time>
      )}
      {todo && !dueDate && addedAt && (
        <span className="text-muted-foreground text-small col-start-2 md:mr-1.5">
          Added {dayName(addedAt)}
        </span>
      )}
      <Button
        asChild
        variant={primary ? "default" : "secondary"}
        className="col-start-3 row-span-2 row-start-1 max-md:h-9 max-md:px-4"
      >
        <Link
          href={`/assignments/detail?id=${id}`}
          aria-label={`${action} ${title}`}
        >
          {action}
        </Link>
      </Button>
    </li>
  );
}
