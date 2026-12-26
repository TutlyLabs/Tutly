"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Copy } from "lucide-react";

import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { groupCourses, type CourseGroup } from "@/lib/batches";
import { useCan } from "@/lib/permissions/client";
import { plural } from "@/lib/plural";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { Facts, Panel } from "@tutly/ui/panel";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";
import { TabRow } from "@tutly/ui/tab-row";
import { cn } from "@tutly/utils";

import { batchRows, type BatchRow, type StaffWork } from "./batch-rows";
import { ListSkeleton, TableSkeleton } from "./ListSkeleton";
import { WorkTable, type Batch } from "./WorkTable";

type Overview = RouterOutputs["staffWork"]["overview"];
type Course = Overview["courses"][number];
type Group = CourseGroup<Course>;

export const HOME = "/tutor/assignments";
const OLDER = "older";
const FIRST = 10;
/** As wide as a list with a panel beside it. */
const NARROW = "lg:mr-88";

export const copyHref = (into: string, from?: string, only?: string) =>
  `${HOME}/copy?${new URLSearchParams({
    into,
    ...(from && { from }),
    ...(only && { only }),
  }).toString()}`;

const sum = (
  courses: Course[],
  key: "assignments" | "toMark" | "withoutWork",
) => courses.reduce((total, course) => total + course[key], 0);

export default function StaffAssignments() {
  const { data, isError, refetch } = api.staffWork.overview.useQuery();
  if (!data)
    return isError ? (
      <LoadError
        onRetry={() => void refetch()}
        className="mx-auto max-w-[73.5rem]"
      />
    ) : (
      <ListSkeleton />
    );
  return <Loaded overview={data} />;
}

function Loaded({ overview: { courses, work } }: { overview: Overview }) {
  const router = useRouter();
  const params = useSearchParams();
  const canCopy = useCan("assignment", "create");
  const { groups, older } = useMemo(
    () => ({
      groups: groupCourses(courses.filter(({ isOver }) => !isOver)),
      older: courses.filter(
        ({ isOver, assignments }) => isOver && assignments > 0,
      ),
    }),
    [courses],
  );
  const wanted = params.get("course");
  const old = older.find(({ id }) => id === wanted);
  const isOlder = !!old || params.get("tab") === OLDER || groups.length === 0;
  const group = isOlder
    ? undefined
    : (groups.find((one) => one.courses.some(({ id }) => id === wanted)) ??
      groups[0]);
  const rows = useMemo(
    () => batchRows(work, group ? group.courses.map(({ id }) => id) : []),
    [work, group],
  );

  if (groups.length === 0 && older.length === 0)
    return <NoCourse canAdd={canCopy} />;

  const tabs = [
    ...groups.map((one) => ({
      name: one.courses[0]!.id,
      label: one.title,
      count:
        batchRows(
          work,
          one.courses.map(({ id }) => id),
        ).length || undefined,
    })),
    ...(older.length > 0
      ? [
          {
            name: OLDER,
            label: "Older courses",
            count: sum(older, "assignments"),
          },
        ]
      : []),
  ];
  const open = (query: string) =>
    router.replace(`${HOME}?${query}`, { scroll: false });
  // The batch that misses the most is the one to copy into.
  const emptiest = group?.courses.reduce((least, course) =>
    course.assignments < least.assignments ? course : least,
  );

  return (
    <div className="mx-auto max-w-[73.5rem]">
      <PhoneTitle>Assignments</PhoneTitle>
      <div className="mb-5 flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <TabRow
          label="Courses"
          tabs={tabs}
          value={group?.courses[0]!.id ?? OLDER}
          onChange={(name) =>
            open(name === OLDER ? `tab=${OLDER}` : `course=${name}`)
          }
        />
        {canCopy && emptiest && rows.length > 0 && (
          <Button asChild className="max-md:w-full">
            <Link href={copyHref(emptiest.id)}>
              <Copy />
              Copy
            </Link>
          </Button>
        )}
      </div>
      {group ? (
        <Running
          key={group.courses[0]!.id}
          group={group}
          rows={rows}
          canCopy={canCopy}
          elsewhere={
            sum(courses, "assignments") - sum(group.courses, "assignments")
          }
        />
      ) : old ? (
        <Older key={old.id} course={old} />
      ) : (
        <Rows className={NARROW}>
          {older.map(({ id, title, assignments }) => (
            <Row
              key={id}
              className="relative"
              lead={<SubjectLogo course={title} size={40} />}
              title={
                <Link
                  href={`${HOME}?course=${id}`}
                  className="after:absolute after:inset-0"
                >
                  {title}
                </Link>
              }
              facts={plural(assignments, "assignment")}
            >
              <ChevronRight
                aria-hidden
                className="text-muted-foreground size-4.5 shrink-0"
              />
            </Row>
          ))}
        </Rows>
      )}
    </div>
  );
}

const lacksText = ({ inBatch }: BatchRow) =>
  inBatch.some((work) => work && !work.hasText);

function Running({
  group: { courses },
  rows,
  canCopy,
  elsewhere,
}: {
  group: Group;
  rows: BatchRow[];
  canCopy: boolean;
  /** Assignments in other courses, to copy from. */
  elsewhere: number;
}) {
  const [all, setAll] = useState(false);
  const [onlyTextless, setTextless] = useState(false);
  if (rows.length === 0)
    return (
      <Nothing into={courses[0]!.id} canCopy={canCopy} elsewhere={elsewhere} />
    );

  const batches: Batch[] = courses.map(({ id, label, students }) => ({
    id,
    students,
    label: courses.length > 1 ? label : canCopy ? undefined : "Your group",
  }));
  const textless = rows.filter(lacksText);
  const listed = onlyTextless ? textless : rows;
  const toMark = sum(courses, "toMark");
  const withoutWork = sum(courses, "withoutWork");
  const quiet =
    "hover:text-foreground cursor-pointer underline-offset-4 hover:underline";
  const facts = [
    ...batches.flatMap(({ id, label }, column) => {
      const missing = rows.filter(({ inBatch }) => !inBatch[column]).length;
      const words = `Not in ${label} yet`;
      return missing > 0
        ? [
            {
              name: canCopy ? (
                <Link href={copyHref(id)} className={quiet}>
                  {words}
                </Link>
              ) : (
                words
              ),
              value: missing,
            },
          ]
        : [];
    }),
    ...(canCopy && textless.length > 0
      ? [
          {
            name: (
              <button
                type="button"
                aria-pressed={onlyTextless}
                onClick={() => setTextless(!onlyTextless)}
                className={quiet}
              >
                Without text
              </button>
            ),
            value: textless.length,
          },
        ]
      : []),
    ...(toMark > 0
      ? [
          {
            name: (
              <Link href={`${HOME}/submissions`} className={quiet}>
                To mark
              </Link>
            ),
            value: toMark,
          },
        ]
      : []),
    ...(withoutWork > 0
      ? [{ name: "Never handed in anything", value: withoutWork }]
      : []),
  ];
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10">
      <WorkTable
        title={onlyTextless ? "Without text" : "Handed in"}
        aside={
          onlyTextless && (
            <SectionAction onClick={() => setTextless(false)}>
              All {rows.length}
            </SectionAction>
          )
        }
        batches={batches}
        rows={listed}
        shown={all ? listed.length : FIRST}
        onShowAll={() => setAll(true)}
        copyHref={
          canCopy
            ? (row, { id }) => {
                const source = row.inBatch.find(Boolean);
                return copyHref(id, source?.courseId, source?.id);
              }
            : undefined
        }
      />
      {facts.length > 0 && (
        <aside className="max-lg:mt-8">
          <Panel title="Your progress">
            <Facts items={facts} />
          </Panel>
        </aside>
      )}
    </div>
  );
}

function Older({ course: { id, title, students } }: { course: Course }) {
  const [all, setAll] = useState(false);
  const { data, isError, refetch } = api.staffWork.of.useQuery({
    courseIds: [id],
  });
  if (!data)
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <TableSkeleton />
    );
  const rows = batchRows<StaffWork>(data, [id]);
  return (
    <WorkTable
      title={title}
      aside={
        <SectionAction asChild>
          <Link href={`${HOME}?tab=${OLDER}`}>All older courses</Link>
        </SectionAction>
      }
      batches={[{ id, students }]}
      rows={rows}
      shown={all ? rows.length : FIRST}
      onShowAll={() => setAll(true)}
    />
  );
}

function Nothing({
  into,
  canCopy,
  elsewhere,
}: {
  into: string;
  canCopy: boolean;
  elsewhere: number;
}) {
  if (!canCopy || elsewhere === 0)
    return (
      <EmptyPage thing="memo" title="No assignments yet">
        {canCopy
          ? "Add the first one on the page of a class. Your students see it at once."
          : "They show here as soon as somebody who runs the course adds one."}
      </EmptyPage>
    );
  return (
    <Section title="First steps" className={cn("mt-0", NARROW)}>
      <Rows>
        <Row
          className="max-md:flex-wrap"
          lead={
            <RowMark>
              <Copy />
            </RowMark>
          }
          title="Copy from another course"
          facts={`${plural(elsewhere, "assignment")} with text, starter code and tests`}
        >
          <Button asChild className="max-md:w-full">
            <Link href={copyHref(into)}>Choose</Link>
          </Button>
        </Row>
      </Rows>
    </Section>
  );
}

const NoCourse = ({ canAdd }: { canAdd: boolean }) => (
  <div className="mx-auto max-w-[73.5rem]">
    <PhoneTitle>Assignments</PhoneTitle>
    <EmptyPage
      thing="memo"
      title="No course yet"
      action={
        canAdd && (
          <Button asChild>
            <Link href="/courses">Go to courses</Link>
          </Button>
        )
      }
    >
      {canAdd
        ? "Assignments belong to a course. Add one first."
        : "Assignments show here once you have a group of students."}
    </EmptyPage>
  </div>
);
