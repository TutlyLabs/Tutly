import Link from "next/link";
import { CircleDashed, CircleDotDashed } from "lucide-react";

import { dueWords } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import { Parts } from "@tutly/ui/parts";
import { cn } from "@tutly/utils";

import { StatusMark } from "./StatusMark";
import { SubjectLogo } from "./SubjectLogo";

export interface WorkRowProps {
  id: string;
  title: string;
  dueDate: Date | null;
  started: boolean;
  classNumber: number | null;
  course: { id: string; title: string };
  /** Names the course, for a student with more than one. */
  showCourse: boolean;
  /** Only the most urgent row of a list has the filled button. */
  primary?: boolean;
}

export function WorkRow({
  id,
  title,
  dueDate,
  started,
  classNumber,
  course,
  showCourse,
  primary,
}: WorkRowProps) {
  const due = dueDate && dueWords(dueDate);
  return (
    <li className="grid min-w-0 grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 py-3.25 md:flex md:gap-3.5">
      {showCourse ? (
        <SubjectLogo
          course={course.title}
          className="row-span-2 self-start max-md:!size-10 md:self-center"
        />
      ) : (
        <StatusMark className="row-span-2 self-start md:self-center">
          {started ? <CircleDotDashed /> : <CircleDashed />}
        </StatusMark>
      )}
      <div className="min-w-0 md:flex-1">
        <p className="text-item line-clamp-2">{title}</p>
        <Parts className="text-muted-foreground text-small">
          {showCourse && course.title}
          {classNumber && `Class ${classNumber}`}
          {started ? "Started" : "Not started"}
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
      <Button
        asChild
        variant={primary ? "default" : "secondary"}
        className="col-start-3 row-span-2 row-start-1 max-md:h-9 max-md:px-4"
      >
        <Link
          href={`/assignments/detail?id=${id}`}
          aria-label={`${started ? "Continue" : "Start"} ${title}`}
        >
          {started ? "Continue" : "Start"}
        </Link>
      </Button>
    </li>
  );
}
