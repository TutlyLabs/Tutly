import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Users } from "lucide-react";

import { ShareBar } from "@/components/teach/ShareBar";
import { hasName } from "@/lib/class-names";
import { plural } from "@/lib/plural";
import { dayName } from "@/lib/when";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { useIsMobile } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { OutOf, Panel } from "@tutly/ui/panel";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { RowMark } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { cn } from "@tutly/utils";
import { classTitle } from "@tutly/utils/titles";

import { GroupRow, GroupTable } from "./GroupTable";
import { reportHref } from "./hrefs";
import { ReportSkeleton } from "./ReportSkeleton";

type Report = RouterOutputs["reports"]["course"];

const FIRST = 8;
const GRID =
  "grid items-center gap-x-4 grid-cols-[minmax(0,1fr)_7rem_1rem] md:grid-cols-[minmax(0,1fr)_10rem_7rem_7rem_1rem]";
const HEAD = "text-muted-foreground border-line border-b pb-2 text-[0.8125rem]";

const percent = (value: number | null) => (value === null ? "" : `${value}%`);

export function Overview({
  courseId,
  section,
}: {
  courseId: string;
  section?: string;
}) {
  const { data, isError, refetch } = api.reports.course.useQuery({
    courseId,
    section,
  });
  if (!data) {
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <ReportSkeleton onlyBody />
    );
  }
  if (data.students === 0) {
    return (
      <EmptyState thing="hourglass" title="No students yet">
        The numbers of this course start with its first students.
      </EmptyState>
    );
  }
  return (
    <>
      <Numbers report={data} />
      <Attendance classes={data.classes} />
      <Sections courseId={courseId} sections={data.sections} />
      <Assignments report={data} />
      <MentorGroups
        courseId={courseId}
        section={section}
        mentors={data.mentors}
      />
    </>
  );
}

/** What is not known is left out, never shown as a zero. */
export function Numbers({
  report,
}: {
  report: Pick<Report, "students" | "attendance" | "handedIn" | "toMark">;
}) {
  const { students, attendance, handedIn, toMark } = report;
  const numbers = [
    { name: students === 1 ? "Student" : "Students", value: students },
    attendance !== null && {
      name: "Average attendance",
      value: percent(attendance),
    },
    handedIn !== null && { name: "Handed in", value: percent(handedIn) },
    { name: "To mark", value: toMark },
  ].filter((number) => number !== false);
  return (
    <Panel>
      <dl className="max-md:divide-line grid grid-cols-2 gap-y-4 md:flex">
        {numbers.map(({ name, value }) => (
          <div
            key={name}
            className="md:border-line flex flex-1 flex-col-reverse md:not-first:border-l md:not-first:pl-5"
          >
            <dt className="text-muted-foreground text-small">{name}</dt>
            <dd className="text-2xl leading-tight font-semibold tracking-[-0.03em]">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

/** As many bars as a finger can tell apart. */
const ON_A_PHONE = 20;

/** The only chart. A class without a report is a gap, never a zero. */
function Attendance({ classes: all }: { classes: Report["classes"] }) {
  const isPhone = useIsMobile();
  const [pointed, setPointed] = useState<number>();
  const classes = isPhone ? all.slice(-ON_A_PHONE) : all;
  if (!classes.some(({ present }) => present !== null)) return null;
  const nameOf = (item: Report["classes"][number]) =>
    item.number === null || hasName(item.title)
      ? classTitle(item.title)
      : `Class ${item.number}`;
  const wordsOf = (item: Report["classes"][number]) =>
    `${nameOf(item)}, ${dayName(item.heldAt)}: ${
      item.present === null ? "no report" : `${item.present}% there`
    }`;
  const labels = isPhone ? 5 : 11;
  const step =
    [1, 2, 5, 10, 20].find((n) => classes.length / n <= labels) ?? 50;
  const shown = pointed === undefined ? undefined : classes[pointed];
  return (
    <Section
      title="Attendance"
      aside={
        (shown ?? classes.length < all.length) && (
          <span
            aria-hidden
            className="text-muted-foreground text-small truncate"
          >
            {shown ? wordsOf(shown) : `Last ${classes.length} classes`}
          </span>
        )
      }
    >
      <div aria-hidden className="mt-4 flex gap-2.5">
        <div className="text-muted-foreground text-micro relative h-44 w-8 shrink-0">
          {[100, 50, 0].map((value) => (
            <span
              key={value}
              style={{ top: `${100 - value}%` }}
              className="absolute right-0 -translate-y-1/2"
            >
              {value}%
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div
            onPointerLeave={() => setPointed(undefined)}
            className="border-line relative flex h-44 border-b"
          >
            <span className="border-line absolute inset-x-0 top-0 border-t" />
            <span className="border-line absolute inset-x-0 top-1/2 border-t" />
            {classes.map((item, index) => (
              <span
                key={item.id}
                onPointerEnter={() => setPointed(index)}
                onPointerDown={() => setPointed(index)}
                className="relative flex h-full max-w-9 min-w-0 flex-1 items-end px-px md:px-[1.5px]"
              >
                {item.present === null ? (
                  <span className="bg-track mb-px h-1 w-full rounded-full" />
                ) : (
                  <span
                    style={{ height: `${item.present}%` }}
                    className={cn(
                      "min-h-0.5 w-full rounded-t-[4px] transition-colors duration-150",
                      index === pointed ? "bg-foreground" : "bg-foreground/70",
                    )}
                  />
                )}
              </span>
            ))}
          </div>
          <div className="text-muted-foreground text-micro mt-1.5 flex">
            {classes.map(({ id, number }, index) => {
              const label = number ?? index + 1;
              return (
                <span key={id} className="max-w-9 min-w-0 flex-1 text-center">
                  <span className="relative left-1/2 inline-block -translate-x-1/2 whitespace-nowrap">
                    {(label === 1 || label % step === 0) && label}
                  </span>
                </span>
              );
            })}
          </div>
          <p className="text-muted-foreground text-micro mt-0.5 text-center">
            Class
          </p>
        </div>
      </div>
      {classes.some(({ present }) => present === null) && (
        <p className="text-muted-foreground text-small mt-2 pl-10.5">
          A grey line is a class without a report.
        </p>
      )}
      <ul className="sr-only">
        {all.map((item) => (
          <li key={item.id}>{wordsOf(item)}</li>
        ))}
      </ul>
    </Section>
  );
}

function Assignments({
  report: { assignments, students },
}: {
  report: Report;
}) {
  const [all, setAll] = useState(false);
  if (assignments.length === 0) return null;
  return (
    <Section title="Assignments">
      <div role="table" aria-label="Assignments">
        <div role="row" className={cn(GRID, HEAD)}>
          <span role="columnheader">Assignment</span>
          <span role="columnheader">Handed in</span>
          <span role="columnheader" className="max-md:hidden">
            All tests passed
          </span>
          <span role="columnheader" className="max-md:hidden">
            Average mark
          </span>
        </div>
        {assignments.slice(0, all ? undefined : FIRST).map((item) => (
          <Link
            key={item.id}
            role="row"
            href={`/assignments/detail?id=${item.id}`}
            className={cn(
              GRID,
              "group border-line border-b py-3 last:border-b-0",
            )}
          >
            <span role="cell" className="min-w-0">
              <span className="text-item line-clamp-2 underline-offset-4 group-hover:underline">
                {item.title}
              </span>
              {item.classNumber && (
                <span className="text-muted-foreground text-small block">
                  Class {item.classNumber}
                </span>
              )}
            </span>
            <span role="cell">
              <ShareBar
                value={item.handedIn}
                max={students}
                label={`${item.title}: handed in`}
              />
            </span>
            <b role="cell" className="font-semibold max-md:hidden">
              {percent(item.allTestsPassed)}
            </b>
            <span role="cell" className="font-semibold max-md:hidden">
              {item.average !== null && <OutOf value={item.average} of={10} />}
            </span>
            <ChevronRight
              aria-hidden
              className="text-muted-foreground size-4.25"
            />
          </Link>
        ))}
      </div>
      {!all && assignments.length > FIRST && (
        <Button
          variant="secondary"
          className="mt-3.5 w-full"
          onClick={() => setAll(true)}
        >
          Show all {assignments.length}
        </Button>
      )}
    </Section>
  );
}

function Sections({
  courseId,
  sections,
}: {
  courseId: string;
  sections: Report["sections"];
}) {
  if (sections.length === 0) return null;
  return (
    <Section title="Sections">
      <GroupTable label="Sections" first="Section">
        {sections.map(({ name, students, ...numbers }) => (
          <GroupRow
            key={name ?? ""}
            lead={
              <RowMark className="text-sm font-medium">
                {name === null ? <Users aria-hidden /> : name.slice(0, 2)}
              </RowMark>
            }
            title={name === null ? "Without a section" : `Section ${name}`}
            detail={plural(students, "student")}
            href={
              name === null
                ? undefined
                : reportHref(courseId, "overview", { section: name })
            }
            numbers={numbers}
          />
        ))}
      </GroupTable>
    </Section>
  );
}

/** By name, never by how well a group does. */
function MentorGroups({
  courseId,
  section,
  mentors,
}: {
  courseId: string;
  section?: string;
  mentors: Report["mentors"];
}) {
  if (!mentors?.length) return null;
  return (
    <Section title="Mentor groups">
      <div role="table" aria-label="Mentor groups">
        <div role="row" className={cn(GRID, HEAD)}>
          <span role="columnheader">Mentor</span>
          <span role="columnheader">In the last class</span>
          <span role="columnheader" className="max-md:hidden">
            Handed in
          </span>
          <span role="columnheader" className="max-md:hidden">
            To mark
          </span>
        </div>
        {mentors.map(({ person, students, inLastClass, handedIn, toMark }) => (
          <Link
            key={person.id}
            role="row"
            href={reportHref(courseId, "students", {
              mentor: person.username,
              section,
            })}
            className={cn(
              GRID,
              "group border-line border-b py-3 last:border-b-0",
            )}
          >
            <span role="cell" className="flex min-w-0 items-center gap-3.5">
              <PersonAvatar
                accountId={person.id}
                src={person.image}
                size={40}
              />
              <span className="min-w-0">
                <span className="text-item block truncate underline-offset-4 group-hover:underline">
                  {person.name}
                </span>
                <span className="text-muted-foreground text-small block">
                  {plural(students, "student")}
                </span>
              </span>
            </span>
            <b role="cell" className="font-semibold">
              {percent(inLastClass)}
            </b>
            <b role="cell" className="font-semibold max-md:hidden">
              {percent(handedIn)}
            </b>
            <b role="cell" className="font-semibold max-md:hidden">
              {toMark}
            </b>
            <ChevronRight
              aria-hidden
              className="text-muted-foreground size-4.25"
            />
          </Link>
        ))}
      </div>
    </Section>
  );
}
