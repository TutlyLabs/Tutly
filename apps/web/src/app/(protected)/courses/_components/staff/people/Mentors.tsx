import { useState } from "react";

import { plural } from "@/lib/plural";
import { capital, dayName } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { cn } from "@tutly/utils";

import { reportHref } from "../../../../tutor/report/_components/hrefs";
import { ReportSkeleton } from "../../../../tutor/report/_components/ReportSkeleton";
import type { Leaving } from "./PersonMenu";
import { PersonMenu, RemoveDialog } from "./PersonMenu";

const GRID =
  "grid items-center gap-x-4 grid-cols-[minmax(0,1fr)_2.25rem] md:grid-cols-[minmax(0,1fr)_7rem_7rem_8.5rem_2.25rem]";

export function Mentors({
  courseId,
  onAdd,
}: {
  courseId: string;
  onAdd: () => void;
}) {
  const [leaving, setLeaving] = useState<Leaving>();
  const { data, isError, refetch } = api.staffCourses.mentors.useQuery({
    courseId,
  });
  if (!data) {
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <ReportSkeleton onlyBody />
    );
  }
  if (data.length === 0) {
    return (
      <EmptyState
        thing="books"
        title="No mentors yet"
        action={
          <Button variant="secondary" onClick={onAdd}>
            Add a mentor
          </Button>
        }
      >
        Each of them looks after a part of the students.
      </EmptyState>
    );
  }
  return (
    <>
      <div role="table" aria-label="Mentors">
        <div
          role="row"
          className={cn(
            GRID,
            "text-muted-foreground border-line border-b pb-2 text-[0.8125rem] max-md:sr-only",
          )}
        >
          {["Mentor", "Students", "To mark", "Last here"].map((name) => (
            <span key={name} role="columnheader">
              {name}
            </span>
          ))}
          <span role="columnheader" className="sr-only">
            More
          </span>
        </div>
        {data.map(({ person, students, toMark, lastHere }) => (
          <div
            key={person.id}
            role="row"
            className={cn(GRID, "border-line border-b py-2.5 last:border-b-0")}
          >
            <span role="cell" className="flex min-w-0 items-center gap-3.5">
              <PersonAvatar
                accountId={person.id}
                src={person.image}
                size={40}
              />
              <span className="min-w-0">
                <span className="text-item block truncate">{person.name}</span>
                <span className="text-muted-foreground text-small block truncate max-md:hidden">
                  {person.username}
                </span>
                <span
                  aria-hidden
                  className="text-muted-foreground text-small block truncate md:hidden"
                >
                  {plural(students, "student")}, {toMark} to mark
                </span>
              </span>
            </span>
            <b role="cell" className="font-semibold max-md:sr-only">
              {students}
            </b>
            <b role="cell" className="font-semibold max-md:sr-only">
              {toMark}
            </b>
            <span
              role="cell"
              className="text-muted-foreground text-small max-md:sr-only"
            >
              {lastHere ? capital(dayName(lastHere)) : "Never"}
            </span>
            <span role="cell">
              <PersonMenu
                person={person}
                href={reportHref(courseId, "students", person.username)}
                hrefLabel="Report of the group"
                onRemove={() => setLeaving({ person, students, handedIn: 0 })}
              />
            </span>
          </div>
        ))}
      </div>
      <RemoveDialog
        courseId={courseId}
        leaving={leaving}
        onClose={() => setLeaving(undefined)}
      />
    </>
  );
}
