"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { keepPreviousData } from "@tanstack/react-query";
import { ChevronRight, Plus } from "lucide-react";

import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { SearchBox } from "@/components/teach/SearchBox";
import { plural } from "@/lib/plural";
import { capital, dayName } from "@/lib/when";
import { api, type RouterInputs, type RouterOutputs } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Pagination } from "@tutly/ui/pagination";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { TabRow } from "@tutly/ui/tab-row";
import { cn } from "@tutly/utils";

import { CannotSignIn } from "./CannotSignIn";
import { CollegeTabs } from "./CollegeTabs";
import { addListHref, EVERYBODY, personHref } from "./hrefs";
import { PeopleSkeleton } from "./PeopleSkeleton";

type Group = NonNullable<RouterInputs["people"]["everybody"]["group"]>;
type Person = RouterOutputs["people"]["everybody"]["items"][number];

const LISTS = [
  { name: "all", label: "All" },
  { name: "mentors", label: "Mentors" },
  { name: "withoutCourse", label: "Without a course" },
  { name: "cannotSignIn", label: "Cannot sign in yet" },
] as const satisfies { name: Group; label: string }[];

const ADDRESS: Record<Group, string> = {
  all: EVERYBODY,
  mentors: `${EVERYBODY}?list=mentors`,
  withoutCourse: `${EVERYBODY}?list=without-course`,
  cannotSignIn: `${EVERYBODY}?list=cannot-sign-in`,
};
const PAGE_ROWS = 25;

const ROLES: Record<Person["role"], string | null> = {
  STUDENT: null,
  MENTOR: "Mentor",
  INSTRUCTOR: "Instructor",
};

/** The people of the whole college. It takes the place of three older pages. */
export function EverybodyPage() {
  const wanted = useSearchParams().get("list");
  const group =
    LISTS.find(({ name }) => ADDRESS[name].endsWith(`list=${wanted}`))?.name ??
    "all";
  const [text, setText] = useState("");
  const search = useDebounce(text.trim(), 300);
  const filter = `${group} ${search}`;
  const [paged, setPaged] = useState({ filter, page: 1 });
  const { data, isError, isPlaceholderData, refetch } =
    api.people.everybody.useQuery(
      {
        group,
        search: search || undefined,
        page: paged.filter === filter ? paged.page : 1,
        limit: PAGE_ROWS,
      },
      { placeholderData: keepPreviousData },
    );
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <PhoneTitle>Courses</PhoneTitle>
      <div className="mb-4 flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <CollegeTabs value="people" />
        <Button asChild className="max-md:w-full">
          <Link href={addListHref()}>
            <Plus />
            Add people
          </Link>
        </Button>
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <TabRow<Group>
          quiet
          label="Which people"
          tabs={LISTS.map((list) => ({
            ...list,
            count: data?.counts[list.name],
          }))}
          value={group}
          onChange={(name) =>
            window.history.replaceState(null, "", ADDRESS[name])
          }
        />
        {group !== "cannotSignIn" && (
          <SearchBox
            label="Name or roll number"
            value={text}
            onChange={setText}
            className="max-md:w-full md:w-64"
          />
        )}
      </div>
      {group === "cannotSignIn" ? (
        <CannotSignIn />
      ) : !data ? (
        isError ? (
          <LoadError onRetry={() => void refetch()} />
        ) : (
          <PeopleSkeleton />
        )
      ) : (
        <>
          {data.items.length === 0 ? (
            <p className="text-muted-foreground py-6">
              {search
                ? `Nobody here is called “${search}”.`
                : group === "withoutCourse"
                  ? "Everybody is in a course."
                  : "Nobody here yet."}
            </p>
          ) : (
            <Table people={data.items} isOld={isPlaceholderData} />
          )}
          {data.totalPages > 1 && (
            <Pagination
              className="mt-5"
              page={data.page}
              pageSize={PAGE_ROWS}
              total={data.total}
              onPageChange={(page) => setPaged({ filter, page })}
            />
          )}
        </>
      )}
    </div>
  );
}

const GRID =
  "grid items-center gap-x-4 grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_17rem_8.5rem_1.125rem]";

function Table({ people, isOld }: { people: Person[]; isOld: boolean }) {
  return (
    <div role="table" aria-label="People" className={cn(isOld && "opacity-60")}>
      <div
        role="row"
        className={cn(
          GRID,
          "text-muted-foreground border-line border-b pb-2 text-[0.8125rem] max-md:sr-only",
        )}
      >
        <span role="columnheader">Name</span>
        <span role="columnheader">Course</span>
        <span role="columnheader">Last here</span>
      </div>
      {people.map(({ person, role, courses, lastHere, isDisabled }) => {
        const [course] = courses;
        const place =
          courses.length > 1
            ? plural(courses.length, "course")
            : (course?.title ?? "No course");
        const seen = lastHere ? capital(dayName(lastHere)) : "Never";
        return (
          <div
            key={person.id}
            role="row"
            className={cn(
              GRID,
              "border-line relative border-b py-2.75 last:border-b-0",
              isDisabled && "text-muted-foreground",
            )}
          >
            <span role="cell" className="flex min-w-0 items-center gap-3.5">
              <PersonAvatar
                accountId={person.id}
                src={person.image}
                size={40}
              />
              <span className="min-w-0">
                <Link
                  href={personHref(person.username)}
                  className="text-item block truncate after:absolute after:inset-0"
                >
                  {person.name}
                </Link>
                <span className="text-muted-foreground text-small block truncate">
                  {[person.username, ROLES[role], isDisabled && "Turned off"]
                    .filter(Boolean)
                    .join(", ")}
                </span>
                <span className="text-muted-foreground text-small block truncate md:hidden">
                  {place}
                </span>
              </span>
            </span>
            <span
              role="cell"
              className="text-muted-foreground text-small truncate max-md:hidden"
            >
              {place}
            </span>
            <span
              role="cell"
              className="text-muted-foreground text-small max-md:text-right"
            >
              {seen}
            </span>
            <ChevronRight
              aria-hidden
              className="text-muted-foreground size-4.5 max-md:hidden"
            />
          </div>
        );
      })}
    </div>
  );
}
