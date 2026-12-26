import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData } from "@tanstack/react-query";
import { ChevronRight, X } from "lucide-react";

import { SearchBox } from "@/components/teach/SearchBox";
import { ShareBar } from "@/components/teach/ShareBar";
import { capital, dayName } from "@/lib/when";
import type { RouterInputs, RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Pagination } from "@tutly/ui/pagination";
import { OutOf } from "@tutly/ui/panel";
import { Parts } from "@tutly/ui/parts";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { TabRow } from "@tutly/ui/tab-row";
import { cn } from "@tutly/utils";

import { reportHref, studentHref } from "./hrefs";
import { ReportSkeleton } from "./ReportSkeleton";
import type { Sort, SortBy } from "./SortHead";
import { nextSort, SortHead, SORTS } from "./SortHead";

type Group = NonNullable<RouterInputs["reports"]["students"]["group"]>;
type Student = RouterOutputs["reports"]["students"]["items"][number];

const FIRST_ROWS = 10;
const ALL_ROWS = 100;
const GRID =
  "grid items-center gap-x-4 grid-cols-[minmax(0,1fr)_6.5rem_1rem] lg:grid-cols-[minmax(0,1fr)_9rem_9rem_5.5rem_4rem_7.5rem_1rem]";
const WIDE = "max-lg:hidden";

export function StudentsTable({
  courseId,
  section,
  sort,
  onSort,
}: {
  courseId: string;
  section?: string;
  /** Also decides the order of the file. */
  sort: Sort | undefined;
  onSort: (sort: Sort | undefined) => void;
}) {
  const router = useRouter();
  const mentorUsername = useSearchParams().get("mentor") ?? undefined;
  const [group, setGroup] = useState<Group>("ALL");
  const [text, setText] = useState("");
  const search = useDebounce(text.trim(), 300);
  const [showsAll, setShowsAll] = useState(false);
  const [page, setPage] = useState(1);
  const [shown, setShown] = useState<SortBy>(sort?.by ?? "ATTENDANCE");
  const sortBy = (by: SortBy) => {
    onSort(nextSort(sort, by));
    setShown(by);
    setPage(1);
  };
  const limit = showsAll ? ALL_ROWS : FIRST_ROWS;
  const { data, isError, isPlaceholderData, refetch } =
    api.reports.students.useQuery(
      { courseId, section, group, mentorUsername, search, sort, page, limit },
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
  const mentor = mentorUsername && (items[0]?.mentor?.name ?? mentorUsername);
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
            {
              name: "NOTHING_HANDED_IN",
              label: "Nothing handed in",
              count: counts.NOTHING_HANDED_IN,
            },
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
      {mentor && (
        <Button
          size="sm"
          variant="secondary"
          className="mb-3"
          aria-label={`Show all, not only the group of ${mentor}`}
          onClick={() =>
            router.replace(reportHref(courseId, "students", { section }))
          }
        >
          Group of {mentor}
          <X />
        </Button>
      )}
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
              "text-muted-foreground border-line border-b pb-2 text-[0.8125rem]",
            )}
          >
            <span role="columnheader">Student</span>
            <span role="columnheader" className={WIDE}>
              Mentor
            </span>
            {SORTS.map((by) => (
              <SortHead
                key={by}
                by={by}
                sort={sort}
                isShown={by === shown}
                onSort={sortBy}
              />
            ))}
          </div>
          {items.map((student) => (
            <StudentRow
              key={student.person.id}
              courseId={courseId}
              student={student}
              showsSection={!section}
              shown={shown}
            />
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

function StudentRow({
  courseId,
  student,
  showsSection,
  shown,
}: {
  courseId: string;
  student: Student;
  showsSection: boolean;
  /** The one number there is room for on a phone. */
  shown: SortBy;
}) {
  const { person, mentor, attended, held, handedIn, work, points, lastHere } =
    student;
  const only = (by: SortBy) => (by === shown ? undefined : WIDE);
  return (
    <Link
      role="row"
      href={studentHref(courseId, person.username)}
      className={cn(GRID, "group border-line border-b py-2.5 last:border-b-0")}
    >
      <span role="cell" className="flex min-w-0 items-center gap-3.5">
        <PersonAvatar accountId={person.id} src={person.image} size={40} />
        <span className="min-w-0">
          <span className="text-item block truncate underline-offset-4 group-hover:underline">
            {person.name}
          </span>
          <Parts className="text-muted-foreground text-small">
            {person.username}
            {showsSection && student.section && `Section ${student.section}`}
          </Parts>
        </span>
      </span>
      <span
        role="cell"
        className={cn("text-muted-foreground text-small truncate", WIDE)}
      >
        {mentor?.name}
      </span>
      <span role="cell" className={only("ATTENDANCE")}>
        {held > 0 && (
          <ShareBar
            value={attended}
            max={held}
            label={`Classes attended by ${person.name}`}
          />
        )}
      </span>
      <span role="cell" className={cn("font-semibold", only("HANDED_IN"))}>
        {work > 0 && <OutOf value={handedIn} of={work} />}
      </span>
      <b role="cell" className={cn("font-semibold", only("MARKS"))}>
        {points}
      </b>
      <span
        role="cell"
        className={cn("text-muted-foreground text-small", only("LAST_HERE"))}
      >
        {lastHere ? capital(dayName(lastHere)) : "Never"}
      </span>
      <ChevronRight aria-hidden className="text-muted-foreground size-4.25" />
    </Link>
  );
}
