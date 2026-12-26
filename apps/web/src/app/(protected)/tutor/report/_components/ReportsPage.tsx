"use client";

import { useRouter } from "next/navigation";
import { ChevronDown, Download } from "lucide-react";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { groupCourses } from "@/lib/batches";
import { useCan } from "@/lib/permissions/client";
import { api } from "@/trpc/react";
import { moduleEnabled } from "@tutly/auth/modules";
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { TabRow } from "@tutly/ui/tab-row";
import { toast } from "@tutly/ui/toast";

import { saveCsv, savePdf } from "./download";
import type { ReportTab } from "./hrefs";
import { reportHref } from "./hrefs";
import { MessageToMentors } from "./MessageToMentors";
import { DownloadOutcomes, Outcomes } from "./outcomes/Outcomes";
import { Overview } from "./Overview";
import { ReportSkeleton } from "./ReportSkeleton";
import { StudentsTable } from "./StudentsTable";

export function ReportsPage({
  chosen,
  tab: asked,
}: {
  /** From the address. Without it the course with the most students. */
  chosen: string | null;
  tab: ReportTab;
}) {
  const router = useRouter();
  const canManage = useCan("course", "update");
  const { user } = useAuthSession();
  const hasOutcomes =
    canManage && moduleEnabled(user?.organization, "course_outcomes");
  const tab = asked === "outcomes" && !hasOutcomes ? "overview" : asked;
  const { data: courses, isError, refetch } = api.staffCourses.list.useQuery();
  if (!courses) {
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <ReportSkeleton />
    );
  }
  const [largest] = [...courses].sort(
    (a, b) =>
      Number(a.isOver) - Number(b.isOver) ||
      (b.ownStudents ?? b.students) - (a.ownStudents ?? a.students),
  );
  const course = courses.find(({ id }) => id === chosen) ?? largest;
  if (!course) {
    return (
      <div className="mx-auto max-w-[73.5rem]">
        <PhoneTitle>Reports</PhoneTitle>
        <EmptyState thing="books" title="Nothing to report yet">
          Numbers show up here with the first course and its students.
        </EmptyState>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <PhoneTitle>Reports</PhoneTitle>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <TabRow<ReportTab>
          label="Parts of the report"
          value={tab}
          onChange={(next) => router.replace(reportHref(course.id, next))}
          tabs={[
            { name: "overview", label: "Overview" },
            { name: "students", label: canManage ? "Students" : "Your group" },
            ...(hasOutcomes
              ? [{ name: "outcomes" as const, label: "Outcomes" }]
              : []),
          ]}
        />
        <div className="flex min-w-0 flex-wrap gap-2 max-md:w-full max-md:*:flex-1">
          <CourseMenu
            courses={courses}
            courseId={course.id}
            onChange={(id) => router.replace(reportHref(id, tab))}
          />
          {tab === "outcomes" ? (
            <DownloadOutcomes course={course} />
          ) : (
            <DownloadMenu course={course} />
          )}
          {canManage && tab === "overview" && (
            <MessageToMentors
              key={course.id}
              course={course}
              isOnlyCourse={courses.length === 1}
            />
          )}
        </div>
      </div>
      {tab === "overview" ? (
        <Overview key={course.id} courseId={course.id} />
      ) : tab === "outcomes" ? (
        <Outcomes key={course.id} courseId={course.id} />
      ) : (
        <StudentsTable key={course.id} courseId={course.id} />
      )}
    </div>
  );
}

function CourseMenu({
  courses,
  courseId,
  onChange,
}: {
  courses: { id: string; title: string }[];
  courseId: string;
  onChange: (courseId: string) => void;
}) {
  if (courses.length < 2) return null;
  const groups = groupCourses(courses);
  const all = groups.flatMap((group) => group.courses);
  const label = all.find(({ id }) => id === courseId)?.label;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" size="sm" className="max-w-72 min-w-0">
          <span className="truncate">{label}</span>
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="max-h-[min(26rem,70dvh)] max-w-[min(26rem,calc(100vw-2rem))] overflow-y-auto"
      >
        <DropdownMenuRadioGroup value={courseId} onValueChange={onChange}>
          {all.map(({ id, title }) => (
            <DropdownMenuRadioItem key={id} value={id}>
              <span className="truncate">{title}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DownloadMenu({ course }: { course: { id: string; title: string } }) {
  const utils = api.useUtils();
  const save = async (write: typeof saveCsv | typeof savePdf) => {
    try {
      await write(
        course.title,
        await utils.reports.file.fetch({ courseId: course.id }),
      );
    } catch (error) {
      toast.failed("make the file", error, () => save(write));
    }
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" size="sm">
          <Download />
          Download
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => void save(saveCsv)}>
          For a spreadsheet (.csv)
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void save(savePdf)}>
          To print (.pdf)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
