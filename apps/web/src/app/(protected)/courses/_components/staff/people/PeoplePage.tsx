"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData } from "@tanstack/react-query";
import { Plus } from "lucide-react";

import { Navigate } from "@/components/auth/Navigate";
import { useHeading } from "@/components/shell/heading";
import { PageError } from "@/components/states/PageError";
import { SearchBox } from "@/components/teach/SearchBox";
import { useKeepsRight } from "@/lib/permissions/client";
import type { RouterInputs, RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { TabRow } from "@tutly/ui/tab-row";

import { reportHref } from "../../../../tutor/report/_components/hrefs";
import { ReportSkeleton } from "../../../../tutor/report/_components/ReportSkeleton";
import { CourseSkeleton } from "../../student/CourseSkeleton";
import { CourseTabs, CourseTop } from "../CourseTop";
import type { CoursePage } from "../StaffCourse";
import type { NewRole } from "./AddPeople";
import { AddPeople } from "./AddPeople";
import { FirstPeople } from "./FirstPeople";
import { Mentors } from "./Mentors";
import type { Moving } from "./SectionDialog";
import { SectionDialog } from "./SectionDialog";
import { Students } from "./Students";
import { WithoutMentor } from "./WithoutMentor";

type Group = NonNullable<RouterInputs["reports"]["students"]["group"]>;
export type Student = RouterOutputs["reports"]["students"]["items"][number];

const FIRST_ROWS = 10;
const ALL_ROWS = 100;

const LISTS = [
  { name: "students", label: "Students", group: "ALL" },
  { name: "no-mentor", label: "Without a mentor", group: "NO_MENTOR" },
  { name: "away", label: "Not here for two weeks", group: "NOT_HERE" },
  { name: "never", label: "Never here", group: "NEVER_HERE" },
] as const satisfies { name: string; label: string; group: Group }[];

type ListName = (typeof LISTS)[number]["name"] | "mentors";

export default function PeoplePage({ courseId }: { courseId: string }) {
  useHeading("Courses", "/courses");
  const { data, error, refetch } = api.staffCourses.page.useQuery({
    courseId,
  });
  if (!data) {
    return error ? (
      <PageError error={error} onRetry={() => void refetch()} />
    ) : (
      <CourseSkeleton />
    );
  }
  if (!data.canManage) {
    return <Navigate to={reportHref(courseId, "students")} />;
  }
  return <People course={data} />;
}

function People({ course }: { course: CoursePage }) {
  const courseId = course.id;
  const router = useRouter();
  const show = useSearchParams().get("show");
  const list = LISTS.find(({ name }) => name === show);
  const now: ListName =
    show === "mentors" ? show : (list?.name ?? LISTS[0].name);
  const showsMentors = now === "mentors";

  const mayAdd = useKeepsRight("instructors_add_people");
  const [adding, setAdding] = useState<NewRole>();
  const addMentor = mayAdd ? () => setAdding("MENTOR") : undefined;
  const [moving, setMoving] = useState<Moving>();
  const [text, setText] = useState("");
  const search = useDebounce(text.trim(), 300);
  const [showsAll, setShowsAll] = useState(false);
  const [page, setPage] = useState(1);
  const limit = showsAll || now === "no-mentor" ? ALL_ROWS : FIRST_ROWS;
  const { data, isError, isPlaceholderData, refetch } =
    api.reports.students.useQuery(
      {
        courseId,
        group: list?.group ?? "ALL",
        search: showsMentors ? "" : search,
        page,
        limit,
      },
      { placeholderData: keepPreviousData },
    );

  const role = showsMentors ? "MENTOR" : "STUDENT";
  const isNew = course.students === 0;
  const hasNobody = isNew && course.mentors === 0;
  const tabs = [
    ...LISTS.map(({ name, label, group }) => ({
      name: name as ListName,
      label,
      count: data?.counts[group],
    })),
    { name: "mentors" as const, label: "Mentors", count: course.mentors },
  ].filter(({ name, count }) => {
    const isAlways = name === "students" || name === "mentors";
    return isAlways || name === now || (count ?? 0) > 0;
  });
  const isFirst = hasNobody || (isNew && !showsMentors);
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <CourseTop course={course}>
        {!isFirst && mayAdd && (
          <Button
            // The filled button there is the one that gives them a mentor.
            variant={now === "no-mentor" ? "secondary" : "default"}
            onClick={() => setAdding(role)}
          >
            <Plus />
            {showsMentors ? "Add a mentor" : "Add students"}
          </Button>
        )}
      </CourseTop>
      <CourseTabs course={course} now="people" />
      {!hasNobody && (
        <div className="mb-3 flex min-h-10.5 flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <TabRow<ListName>
            quiet
            label="Which people"
            value={now}
            onChange={(name) => {
              setPage(1);
              setShowsAll(false);
              router.replace(`/courses/manage?id=${courseId}&show=${name}`);
            }}
            tabs={tabs}
          />
          {!showsMentors && !isNew && (
            <div className="flex items-center gap-2 max-md:w-full">
              <Button
                variant="secondary"
                className="max-md:h-11"
                onClick={() => setMoving({})}
              >
                Sections
              </Button>
              <SearchBox
                label="Name or roll number"
                value={text}
                onChange={(value) => {
                  setText(value);
                  setPage(1);
                }}
                className="min-w-0 flex-1 md:w-62.5 md:flex-none"
              />
            </div>
          )}
        </div>
      )}
      {isFirst && !mayAdd ? (
        <EmptyState thing="books" title="Nobody here yet">
          The admin of your college adds the people.
        </EmptyState>
      ) : isFirst ? (
        <FirstPeople needsMentors={hasNobody} onAdd={setAdding} />
      ) : showsMentors ? (
        <Mentors courseId={courseId} onAdd={addMentor} />
      ) : !data ? (
        isError ? (
          <LoadError onRetry={() => void refetch()} />
        ) : (
          <ReportSkeleton onlyBody />
        )
      ) : data.items.length === 0 ? (
        <p className="text-muted-foreground py-6">
          {search
            ? `Nobody here is called “${search}”.`
            : now === "no-mentor"
              ? "Everybody has a mentor."
              : "Nobody here."}
        </p>
      ) : now === "no-mentor" ? (
        <WithoutMentor
          // Other people, other choice.
          key={data.items.map(({ person }) => person.id).join()}
          course={course}
          students={data.items}
          total={data.total}
          onAddMentor={addMentor}
        />
      ) : (
        <Students
          course={course}
          students={data.items}
          total={data.total}
          isOld={isPlaceholderData}
          pageSize={limit}
          page={page}
          onPage={setPage}
          onShowAll={showsAll ? undefined : () => setShowsAll(true)}
          onAddMentor={addMentor}
        />
      )}
      <AddPeople
        course={course}
        role={adding}
        onClose={() => setAdding(undefined)}
      />
      <SectionDialog
        course={course}
        moving={moving}
        onClose={() => setMoving(undefined)}
      />
    </div>
  );
}
