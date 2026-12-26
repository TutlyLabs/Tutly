"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight } from "lucide-react";

import { ShareBar } from "@/components/teach/ShareBar";
import { capital, dayName } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { classTitle } from "@tutly/utils/titles";

import { AddButton } from "./DropReports";
import type { StaffCourse } from "../reports/types";
import { hasAttendance, type ClassOverview } from "./overview";

export const attendanceHref = (classId: string) =>
  `/tutor/attendance/class?id=${classId}`;

function ClassRow({
  item,
  course,
  children,
}: {
  item: ClassOverview;
  /** Named only when the list has classes of several courses. */
  course?: StaffCourse;
  children: React.ReactNode;
}) {
  const title = (
    <span className="max-md:line-clamp-2 max-md:whitespace-normal">
      {classTitle(item.title)}
    </span>
  );
  return (
    <Row
      className="relative"
      lead={
        <RowMark className="size-11">{item.number ?? <CalendarDays />}</RowMark>
      }
      title={
        hasAttendance(item) ? (
          <Link
            href={attendanceHref(item.id)}
            className="underline-offset-4 after:absolute after:inset-0 hover:underline"
          >
            {title}
          </Link>
        ) : (
          title
        )
      }
      facts={
        course
          ? [course.title, dayName(item.heldAt)]
          : capital(dayName(item.heldAt))
      }
    >
      {children}
    </Row>
  );
}

export function ClassRows({
  classes,
  courses,
  first,
  onAdd,
  children,
}: {
  classes: readonly ClassOverview[];
  courses: readonly StaffCourse[];
  /** Rows before "Show all". */
  first: number;
  /** Staff who may add a report. */
  onAdd?: (files: File[], classId: string) => void;
  /** Instead of "Show all", when the rest is on another tab. */
  children?: React.ReactNode;
}) {
  const [showsAll, setShowsAll] = useState(false);
  const isMixed = new Set(classes.map(({ courseId }) => courseId)).size > 1;
  return (
    <>
      <Rows>
        {(showsAll ? classes : classes.slice(0, first)).map((item) => {
          const course = courses.find(({ id }) => id === item.courseId);
          return (
            <ClassRow
              key={item.id}
              item={item}
              course={isMixed ? course : undefined}
            >
              {hasAttendance(item) ? (
                <>
                  <ShareBar
                    value={item.present}
                    max={course?.students ?? item.recorded}
                    label={`Present in ${classTitle(item.title)}`}
                    className="w-24 md:w-47.5"
                  />
                  <ChevronRight
                    aria-hidden
                    className="text-muted-foreground size-4.5 shrink-0 max-md:hidden"
                  />
                </>
              ) : onAdd ? (
                <AddButton
                  label={`Add the report of ${classTitle(item.title)}`}
                  onFiles={(files) => onAdd(files, item.id)}
                />
              ) : (
                <span className="text-muted-foreground text-small shrink-0">
                  No report yet
                </span>
              )}
            </ClassRow>
          );
        })}
      </Rows>
      {children ??
        (!showsAll && classes.length > first && (
          <Button
            variant="secondary"
            className="mt-3.5 w-full"
            onClick={() => setShowsAll(true)}
          >
            Show all {classes.length}
          </Button>
        ))}
    </>
  );
}
