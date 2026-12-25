"use client";

import { useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";

import { PersonRow } from "@/components/teach/PersonRow";
import { SearchBox } from "@/components/teach/SearchBox";
import { ShareBar } from "@/components/teach/ShareBar";
import { api, type RouterInputs } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Pagination } from "@tutly/ui/pagination";
import { Rows } from "@tutly/ui/row";
import { TabRow } from "@tutly/ui/tab-row";
import { cn } from "@tutly/utils";

import { PeopleSkeleton } from "./AttendanceSkeleton";

type Filter = NonNullable<RouterInputs["attendances"]["students"]["filter"]>;

const FIRST_ROWS = 10;
const ALL_ROWS = 100;

/** Every student of a course, the ones who come least at the top. */
export function Students({ courseId }: { courseId: string }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [text, setText] = useState("");
  const search = useDebounce(text.trim(), 300);
  const [showsAll, setShowsAll] = useState(false);
  const [page, setPage] = useState(1);
  const limit = showsAll ? ALL_ROWS : FIRST_ROWS;

  const { data, isError, isPlaceholderData, refetch } =
    api.attendances.students.useQuery(
      { courseId, filter, search: search || undefined, page, limit },
      { placeholderData: keepPreviousData },
    );

  if (isError && !data) return <LoadError onRetry={() => void refetch()} />;
  if (!data) return <PeopleSkeleton />;
  return (
    <>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <TabRow<Filter>
          quiet
          label="Which students"
          value={filter}
          onChange={(name) => {
            setFilter(name);
            setPage(1);
          }}
          tabs={[
            { name: "all", label: "Lowest first" },
            {
              name: "missedLast3",
              label: "Missed the last 3",
              count: data.counts.missedLast3,
            },
            {
              name: "atLeast75",
              label: "75% and more",
              count: data.counts.atLeast75,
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
      {data.items.length === 0 && (
        <p className="text-muted-foreground py-6">
          {search ? `Nobody here is called “${search}”.` : "Nobody here."}
        </p>
      )}
      <Rows className={cn(isPlaceholderData && "opacity-60")}>
        {data.items.map(({ attended, held, last, ...person }) => (
          <PersonRow
            key={person.username}
            person={person}
            last={last}
            middle={
              held > 0 && (
                <ShareBar
                  value={attended}
                  max={held}
                  label={`Classes attended by ${person.name}`}
                  className="w-47.5"
                />
              )
            }
          >
            <b className="w-11 text-right text-[0.9375rem] font-semibold tabular-nums">
              {held > 0 && `${Math.round((attended / held) * 100)}%`}
            </b>
          </PersonRow>
        ))}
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
          onPageChange={setPage}
        />
      )}
    </>
  );
}
