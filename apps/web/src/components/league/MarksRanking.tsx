"use client";

import { useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";

import { CoursePicker } from "@/components/learn/CoursePicker";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { Skeleton } from "@tutly/ui/skeleton";

import type { Ranked } from "./RankTable";
import { RankTable } from "./RankTable";
import { Winners } from "./Winners";

type Filters = RouterOutputs["leaderboard"]["getFilters"];
type Entry = RouterOutputs["leaderboard"]["getGroupRanking"]["items"][number];

const PAGE = 50;

const toRanked = (entry: Entry, username: string): Ranked => ({
  key: entry.userId,
  place: entry.rank,
  name: entry.name,
  image: entry.image,
  points: entry.totalPoints,
  isMe: entry.username === username,
});

/** The marks of a mentor's group, for its students. */
export function GroupMarks({ username }: { username: string }) {
  const filters = api.leaderboard.getFilters.useQuery();
  const { course, picker } = useCourse(filters.data);
  const [page, setPage] = useState(1);
  const ranking = api.leaderboard.getGroupRanking.useQuery(
    { courseId: course?.id ?? "", page, limit: PAGE },
    { enabled: !!course, placeholderData: keepPreviousData },
  );
  if (filters.isError || ranking.isError)
    return <LoadError onRetry={() => void filters.refetch()} />;
  if (filters.data && !course) return <NoCourse />;
  return (
    <div className="max-w-[52rem]">
      {picker}
      <p className="text-muted-foreground mb-4">
        All marks of the students who share your mentor, added up.
      </p>
      <Marks
        data={ranking.data}
        username={username}
        page={page}
        onPage={setPage}
        empty={
          ranking.data && !ranking.data.mentorUsername
            ? {
                title: "No group yet",
                text: "You see one here as soon as you have a mentor.",
              }
            : {
                title: "Nothing is marked yet",
                text: "The first marks of your group show here.",
              }
        }
      />
    </div>
  );
}

const EVERYONE = "all";

/** The marks of a whole course or of one mentor's students, for staff. */
export function CourseMarks({
  username,
  isMentor,
}: {
  username: string;
  isMentor: boolean;
}) {
  const filters = api.leaderboard.getFilters.useQuery();
  const { course, picker } = useCourse(filters.data);
  const [mentor, setMentor] = useState(EVERYONE);
  const [page, setPage] = useState(1);
  const ranking = api.leaderboard.getCourseRanking.useQuery(
    {
      courseId: course?.id ?? "",
      mentorUsername: mentor === EVERYONE ? undefined : mentor,
      page,
      limit: PAGE,
    },
    { enabled: !!course, placeholderData: keepPreviousData },
  );
  if (filters.isError || ranking.isError)
    return <LoadError onRetry={() => void filters.refetch()} />;
  if (filters.data && !course) return <NoCourse />;
  // Someone who mentors in several courses is listed once for each.
  const mentors = [
    ...new Map(
      (filters.data?.mentors ?? []).map((one) => [one.username, one]),
    ).values(),
  ];
  return (
    <div>
      {picker}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground">
          {isMentor
            ? "All marks of your students, added up."
            : "All marks of the course, added up."}
        </p>
        {!isMentor && mentors.length > 1 && (
          <Select
            value={mentor}
            onValueChange={(value) => {
              setMentor(value);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-52" aria-label="Mentor">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={EVERYONE}>All mentors</SelectItem>
              {mentors.map((one) => (
                <SelectItem key={one.username} value={one.username}>
                  {one.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      <Marks
        data={ranking.data}
        username={username}
        page={page}
        onPage={setPage}
        empty={{
          title: "Nothing is marked yet",
          text: "Students show here once their first assignment has marks.",
        }}
      />
    </div>
  );
}

/** The chosen course and, with more than one, the way to choose another. */
export function useCourse(filters: Filters | undefined) {
  const [chosen, setChosen] = useState<string>();
  const courses = (filters?.courses ?? []).filter((one) => one.isPublished);
  const course = courses.find(({ id }) => id === chosen) ?? courses[0];
  const scopes = courses.map(({ id, title }) => ({
    id,
    title,
    detail: "",
    courseIds: [id],
  }));
  const scope = scopes.find(({ id }) => id === course?.id);
  return {
    course,
    picker: scope && scopes.length > 1 && (
      <CoursePicker scopes={scopes} scope={scope} onChange={setChosen} />
    ),
  };
}

function Marks({
  data,
  username,
  page,
  onPage,
  empty,
}: {
  data: { items: Entry[]; totalPages: number } | undefined;
  username: string;
  page: number;
  onPage: (page: number) => void;
  empty: { title: string; text: string };
}) {
  if (!data) {
    return (
      <div aria-busy className="space-y-4">
        <Skeleton className="rounded-panel h-59" />
        <Skeleton className="rounded-panel h-60" />
      </div>
    );
  }
  const people = data.items.map((entry) => toRanked(entry, username));
  if (people.length === 0) {
    return (
      <EmptyState thing="memo" title={empty.title}>
        {empty.text}
      </EmptyState>
    );
  }
  const hasWinners = page === 1 && people.length >= 3;
  return (
    <>
      {hasWinners && <Winners people={people} unit="marks" />}
      <div className="mt-4">
        <RankTable
          people={hasWinners ? people.slice(3) : people}
          unit="marks"
        />
      </div>
      {data.totalPages > 1 && (
        <div className="mt-5 flex items-center justify-center gap-3">
          <Button
            variant="secondary"
            disabled={page === 1}
            onClick={() => onPage(page - 1)}
          >
            Back
          </Button>
          <span className="text-muted-foreground text-small">
            Page {page} of {data.totalPages}
          </span>
          <Button
            variant="secondary"
            disabled={page >= data.totalPages}
            onClick={() => onPage(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </>
  );
}

const NoCourse = () => (
  <EmptyState thing="books" title="No course yet">
    Rankings show here as soon as there is one.
  </EmptyState>
);
