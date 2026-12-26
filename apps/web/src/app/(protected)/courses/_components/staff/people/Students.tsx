import { useState } from "react";

import { MentorChoice } from "@/components/teach/MentorChoice";
import { capital, dayName } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import { Pagination } from "@tutly/ui/pagination";
import { Parts } from "@tutly/ui/parts";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { cn } from "@tutly/utils";

import { studentHref } from "../../../../tutor/report/_components/hrefs";
import type { CoursePage } from "../StaffCourse";
import type { Student } from "./PeoplePage";
import type { Leaving } from "./PersonMenu";
import { PersonMenu, RemoveDialog } from "./PersonMenu";
import type { Moving } from "./SectionDialog";
import { SectionDialog } from "./SectionDialog";

const GRID =
  "grid items-center gap-x-4 grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.25rem] md:grid-cols-[minmax(0,1fr)_15rem_8.5rem_2.25rem]";
const LABEL = "text-muted-foreground block pb-0.5 text-[0.8125rem] md:hidden";

export function Students({
  course,
  students,
  total,
  isOld,
  page,
  pageSize,
  onPage,
  onShowAll,
  onAddMentor,
}: {
  course: CoursePage;
  students: Student[];
  total: number;
  /** Still those of the last search. */
  isOld: boolean;
  page: number;
  pageSize: number;
  onPage: (page: number) => void;
  onShowAll?: () => void;
  onAddMentor?: () => void;
}) {
  const [leaving, setLeaving] = useState<Leaving>();
  const [moving, setMoving] = useState<Moving>();
  return (
    <>
      <div
        role="table"
        aria-label="Students"
        className={cn(isOld && "opacity-60")}
      >
        <div
          role="row"
          className={cn(
            GRID,
            "text-muted-foreground border-line border-b pb-2 text-[0.8125rem] max-md:sr-only",
          )}
        >
          <span role="columnheader">Student</span>
          <span role="columnheader">Mentor</span>
          <span role="columnheader">Last here</span>
          <span role="columnheader" className="sr-only">
            More
          </span>
        </div>
        {students.map(({ person, mentor, section, lastHere, handedIn }) => (
          <div
            key={person.id}
            role="row"
            className={cn(
              GRID,
              "border-line gap-y-2.5 border-b py-3 last:border-b-0 md:py-2.5",
            )}
          >
            <span
              role="cell"
              className="flex min-w-0 items-center gap-3.5 max-md:col-span-2"
            >
              <PersonAvatar
                accountId={person.id}
                src={person.image}
                size={40}
              />
              <span className="min-w-0">
                <span className="text-item block truncate">{person.name}</span>
                <Parts className="text-muted-foreground text-small">
                  {person.username}
                  {section && `Section ${section}`}
                </Parts>
              </span>
            </span>
            <span role="cell" className="min-w-0 max-md:row-start-2">
              <span className={LABEL}>Mentor</span>
              <MentorChoice
                courseId={course.id}
                student={person}
                mentor={mentor}
                mentors={course.mentorList}
                onAddMentor={onAddMentor}
              />
            </span>
            <span
              role="cell"
              className="text-muted-foreground text-small min-w-0 max-md:row-start-2 max-md:self-start"
            >
              <span className={LABEL}>Last here</span>
              <span className="max-md:inline-flex max-md:h-9 max-md:items-center">
                {lastHere ? capital(dayName(lastHere)) : "Never"}
              </span>
            </span>
            <span
              role="cell"
              className="max-md:col-start-3 max-md:row-start-1 max-md:self-start"
            >
              <PersonMenu
                person={person}
                href={studentHref(course.id, person.username)}
                hrefLabel="Attendance and marks"
                onMove={() => setMoving({ person, section })}
                onRemove={() => setLeaving({ person, students: 0, handedIn })}
              />
            </span>
          </div>
        ))}
      </div>
      {onShowAll && total > students.length && (
        <Button
          variant="secondary"
          className="mt-3.5 w-full"
          onClick={onShowAll}
        >
          Show all {total}
        </Button>
      )}
      {!onShowAll && total > pageSize && (
        <Pagination
          className="mt-5"
          page={page}
          pageSize={pageSize}
          total={total}
          onPageChange={onPage}
        />
      )}
      <RemoveDialog
        courseId={course.id}
        leaving={leaving}
        onClose={() => setLeaving(undefined)}
      />
      <SectionDialog
        course={course}
        moving={moving}
        onClose={() => setMoving(undefined)}
      />
    </>
  );
}
