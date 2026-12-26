import { useState } from "react";
import Link from "next/link";
import { keepPreviousData } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";

import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { SearchBox } from "@/components/teach/SearchBox";
import { ShareBar } from "@/components/teach/ShareBar";
import { plural } from "@/lib/plural";
import { capital, dayName } from "@/lib/when";
import type { RouterInputs, RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Pagination } from "@tutly/ui/pagination";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Section } from "@tutly/ui/section";
import { TabRow } from "@tutly/ui/tab-row";
import { cn } from "@tutly/utils";

import { GroupRow, GroupTable } from "./GroupTable";
import { reportHref, studentHref } from "./hrefs";
import { Numbers } from "./Overview";
import { ReportSkeleton } from "./ReportSkeleton";

/** All courses, by semester and name, never by how well one does. */
export function DepartmentOverview({ department }: { department: string }) {
  const { data, isError, refetch } = api.reports.department.useQuery({
    department,
  });
  if (!data) {
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <ReportSkeleton onlyBody />
    );
  }
  return (
    <>
      <Numbers report={data} />
      {data.semesters.map(({ semester, students, courses }) => {
        const title =
          semester === null
            ? data.semesters.length > 1
              ? "Without a semester"
              : "Courses"
            : `Semester ${semester}`;
        return (
          <Section
            key={semester}
            title={title}
            aside={
              <span className="text-muted-foreground text-small">
                {plural(students, "student")}
              </span>
            }
          >
            <GroupTable label={title} first="Course">
              {courses.map(({ id, title: course, image, teacher, ...row }) => (
                <GroupRow
                  key={id}
                  lead={<SubjectLogo course={course} image={image} size={40} />}
                  title={course}
                  detail={teacher.name}
                  href={reportHref(id)}
                  numbers={row}
                />
              ))}
            </GroupTable>
          </Section>
        );
      })}
    </>
  );
}

type Group = NonNullable<
  RouterInputs["reports"]["departmentStudents"]["group"]
>;
type Student = RouterOutputs["reports"]["departmentStudents"]["items"][number];

const FIRST_ROWS = 10;
const ALL_ROWS = 100;
const GRID =
  "grid items-center gap-x-4 grid-cols-[1fr_1.2fr_1fr] md:grid-cols-[minmax(0,1fr)_8.5rem_10.5rem_7.5rem_1rem]";

/** Every student once, over all courses. */
export function DepartmentStudents({ department }: { department: string }) {
  const [group, setGroup] = useState<Group>("ALL");
  const [text, setText] = useState("");
  const search = useDebounce(text.trim(), 300);
  const [showsAll, setShowsAll] = useState(false);
  const [page, setPage] = useState(1);
  const limit = showsAll ? ALL_ROWS : FIRST_ROWS;
  const { data, isError, isPlaceholderData, refetch } =
    api.reports.departmentStudents.useQuery(
      { department, group, search, page, limit },
      { placeholderData: keepPreviousData },
    );
  if (!data) {
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <ReportSkeleton onlyBody />
    );
  }
  const { items, total, counts } = data;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <TabRow<Group>
          quiet
          label="Which students"
          value={group}
          onChange={(name) => {
            setGroup(name);
            setPage(1);
          }}
          tabs={[
            { name: "ALL", label: "Everybody", count: counts.ALL },
            {
              name: "NOT_HERE",
              label: "Not here for two weeks",
              count: counts.NOT_HERE,
            },
            { name: "LOW", label: "Below 75%", count: counts.LOW },
          ]}
        />
        <SearchBox
          label="Name or roll number"
          value={text}
          onChange={(value) => {
            setText(value);
            setPage(1);
          }}
          className="w-full md:w-62.5"
        />
      </div>
      {items.length === 0 ? (
        <p className="text-muted-foreground py-6">
          {search ? `Nobody here is called “${search}”.` : "Nobody here."}
        </p>
      ) : (
        <div
          role="table"
          aria-label="Students"
          className={cn(isPlaceholderData && "opacity-60")}
        >
          <div
            role="row"
            className={cn(
              GRID,
              "text-muted-foreground border-line border-b pb-2 text-[0.8125rem] max-md:sr-only",
            )}
          >
            {[
              "Student",
              "Semester",
              "Attendance, all courses",
              "Last here",
            ].map((name) => (
              <span key={name} role="columnheader">
                {name}
              </span>
            ))}
          </div>
          {items.map((student) => (
            <StudentRow key={student.person.id} student={student} />
          ))}
        </div>
      )}
      {!showsAll && total > FIRST_ROWS && (
        <Button
          variant="secondary"
          className="mt-3.5 w-full"
          onClick={() => setShowsAll(true)}
        >
          Show all {total}
        </Button>
      )}
      {showsAll && total > ALL_ROWS && (
        <Pagination
          className="mt-5"
          page={page}
          pageSize={ALL_ROWS}
          total={total}
          onPageChange={setPage}
        />
      )}
    </>
  );
}

/** "Semester 1, A", or what is known of it. */
export const placeWords = ({
  semester,
  section,
}: Pick<Student, "semester" | "section">) =>
  [
    semester !== null && `Semester ${semester}`,
    section && (semester === null ? `Section ${section}` : section),
  ]
    .filter(Boolean)
    .join(", ");

function StudentRow({ student }: { student: Student }) {
  const { person, courseId, attended, held, lastHere } = student;
  return (
    <Link
      role="row"
      href={studentHref(courseId, person.username)}
      className={cn(
        GRID,
        "group border-line gap-y-2.5 border-b py-2.5 last:border-b-0 max-md:py-3",
      )}
    >
      <span
        role="cell"
        className="flex min-w-0 items-center gap-3.5 max-md:col-span-3"
      >
        <PersonAvatar accountId={person.id} src={person.image} size={40} />
        <span className="min-w-0">
          <span className="text-item block truncate underline-offset-4 group-hover:underline">
            {person.name}
          </span>
          <span className="text-muted-foreground text-small block truncate">
            {person.username}
          </span>
        </span>
      </span>
      <Cell name="Semester">{placeWords(student)}</Cell>
      <Cell name="Attendance">
        {held > 0 && (
          <ShareBar
            value={attended}
            max={held}
            label={`Classes attended by ${person.name}, all courses`}
          />
        )}
      </Cell>
      <Cell name="Last here">
        {lastHere ? capital(dayName(lastHere)) : "Never"}
      </Cell>
      <ChevronRight
        aria-hidden
        className="text-muted-foreground size-4.25 max-md:hidden"
      />
    </Link>
  );
}

const Cell = ({
  name,
  children,
}: {
  name: string;
  children: React.ReactNode;
}) => (
  <span
    role="cell"
    className="text-muted-foreground text-small min-w-0 max-md:self-start"
  >
    <span aria-hidden className="block pb-0.5 text-[0.8125rem] md:hidden">
      {name}
    </span>
    {children}
  </span>
);
