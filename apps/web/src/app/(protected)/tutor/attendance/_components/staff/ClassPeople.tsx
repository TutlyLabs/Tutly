"use client";

import { useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import { EllipsisVertical } from "lucide-react";
import { toast } from "sonner";

import { PersonRow } from "@/components/teach/PersonRow";
import { api, type RouterInputs, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { LoadError } from "@tutly/ui/empty-state";
import { Pagination } from "@tutly/ui/pagination";
import { Rows } from "@tutly/ui/row";
import { cn } from "@tutly/utils";

import { PeopleSkeleton } from "./AttendanceSkeleton";
import { stayOf } from "./stay";

export type PeopleTab = "away" | "early" | "present" | "all";

const FILTERS: Record<
  PeopleTab,
  NonNullable<RouterInputs["attendances"]["listClassAttendance"]["filter"]>
> = { away: "away", early: "below", present: "present", all: "all" };

type Student =
  RouterOutputs["attendances"]["listClassAttendance"]["items"][number];

const FIRST_ROWS = 10;
const ALL_ROWS = 100;

export function ClassPeople({
  classId,
  tab,
  search,
  canChange,
}: {
  classId: string;
  tab: PeopleTab;
  search: string;
  /** Mentors see their own students and change nothing. */
  canChange: boolean;
}) {
  const [showsAll, setShowsAll] = useState(false);
  const [paged, setPaged] = useState({ search, page: 1 });
  const page = paged.search === search ? paged.page : 1;
  const limit = showsAll ? ALL_ROWS : FIRST_ROWS;
  const { data, isError, isPlaceholderData, refetch } =
    api.attendances.listClassAttendance.useQuery(
      {
        classId,
        filter: FILTERS[tab],
        sort: tab === "away" ? "missed" : "name",
        search: search || undefined,
        page,
        limit,
      },
      { placeholderData: keepPreviousData },
    );

  const utils = api.useUtils();
  const setAttended = api.attendances.setAttended.useMutation({
    onSettled: () => utils.attendances.invalidate(),
  });
  const mark = (student: Student, attended: boolean | null) =>
    setAttended.mutate(
      { classId, username: student.username, attended },
      {
        onSuccess: () =>
          toast.success(
            attended === null
              ? `${student.name} is as in the report again`
              : `${student.name} was ${attended ? "there" : "not there"}`,
            attended === null
              ? undefined
              : {
                  action: { label: "Undo", onClick: () => mark(student, null) },
                },
          ),
      },
    );

  if (isError && !data) return <LoadError onRetry={() => void refetch()} />;
  if (!data) return <PeopleSkeleton />;
  if (data.items.length === 0)
    return (
      <p className="text-muted-foreground py-6">
        {search ? `Nobody here is called “${search}”.` : "Nobody."}
      </p>
    );

  const isChanging = (student: Student) =>
    setAttended.isPending &&
    setAttended.variables.username === student.username;
  return (
    <>
      <Rows className={cn(isPlaceholderData && "opacity-60")}>
        {data.items.map((student) => {
          const minutes = student.attendedDuration ?? 0;
          const { isByHand, words } = stayOf(student);
          return (
            <PersonRow
              key={student.username}
              person={{ ...student, id: student.userId }}
              last={student.last}
              note={
                tab === "away" &&
                student.missedInARow > 1 &&
                `Missed ${student.missedInARow} in a row`
              }
              middle={
                tab !== "away" && (
                  <p className="w-44 leading-[1.35]">
                    {minutes > 0 ? (
                      <>
                        <b className="block text-[0.90625rem] font-semibold">
                          {minutes} min
                        </b>
                        <span className="text-muted-foreground text-[0.84375rem]">
                          {words}
                        </span>
                      </>
                    ) : (
                      <span className="text-muted-foreground text-[0.84375rem]">
                        {isByHand
                          ? `Marked ${student.attended ? "present" : "absent"} by hand`
                          : student.attended
                            ? "Present"
                            : "Not in the report"}
                      </span>
                    )}
                  </p>
                )
              }
            >
              {tab === "away" ? (
                canChange && (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="min-w-24.5"
                    disabled={isChanging(student)}
                    onClick={() => mark(student, true)}
                  >
                    Was there
                  </Button>
                )
              ) : (
                <span className="flex items-center gap-1">
                  <span className="text-small font-semibold md:hidden">
                    {minutes > 0 && `${minutes} min`}
                  </span>
                  {canChange && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Change ${student.name}`}
                          disabled={isChanging(student)}
                          className="text-muted-foreground size-8.5"
                        >
                          <EllipsisVertical />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {!student.attended && (
                          <DropdownMenuItem
                            onSelect={() => mark(student, true)}
                          >
                            Was there
                          </DropdownMenuItem>
                        )}
                        {(student.attended || (minutes > 0 && !isByHand)) && (
                          <DropdownMenuItem
                            onSelect={() => mark(student, false)}
                          >
                            Was not there
                          </DropdownMenuItem>
                        )}
                        {isByHand && (
                          <DropdownMenuItem
                            onSelect={() => mark(student, null)}
                          >
                            As in the report
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </span>
              )}
            </PersonRow>
          );
        })}
      </Rows>
      {!showsAll && data.total > FIRST_ROWS && (
        <Button
          variant="secondary"
          className="mt-3.5 w-full"
          onClick={() => setShowsAll(true)}
        >
          Show all {data.total}
        </Button>
      )}
      {showsAll && data.total > ALL_ROWS && (
        <Pagination
          className="mt-5"
          page={page}
          pageSize={ALL_ROWS}
          total={data.total}
          onPageChange={(next) => setPaged({ search, page: next })}
        />
      )}
    </>
  );
}
