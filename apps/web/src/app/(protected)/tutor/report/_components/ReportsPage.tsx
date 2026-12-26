"use client";

import { useRouter } from "next/navigation";
import { Download } from "lucide-react";

import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { useCan } from "@/lib/permissions/client";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { TabRow } from "@tutly/ui/tab-row";
import { toast } from "@tutly/ui/toast";

import { CourseChoice } from "./CourseChoice";
import { saveCsv, savePdf } from "./download";
import type { ReportTab } from "./hrefs";
import { reportHref } from "./hrefs";
import { MessageToMentors } from "./MessageToMentors";
import { Overview } from "./Overview";
import { ReportSkeleton } from "./ReportSkeleton";
import { StudentsTable } from "./StudentsTable";

export function ReportsPage({
  chosen,
  chosenSection,
  tab,
}: {
  /** From the address. Without it the course with the most students. */
  chosen: string | null;
  chosenSection: string | null;
  tab: ReportTab;
}) {
  const router = useRouter();
  const canManage = useCan("course", "update");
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
  const section = course.sections.find((name) => name === chosenSection);
  const key = `${course.id} ${section}`;
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <PhoneTitle>Reports</PhoneTitle>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <TabRow<ReportTab>
          label="Parts of the report"
          value={tab}
          onChange={(next) =>
            router.replace(reportHref(course.id, next, { section }))
          }
          tabs={[
            { name: "overview", label: "Overview" },
            { name: "students", label: canManage ? "Students" : "Your group" },
          ]}
        />
        <div className="flex min-w-0 flex-wrap gap-2 max-md:w-full max-md:*:flex-1">
          <CourseChoice
            courses={courses}
            chosen={{ courseId: course.id, section }}
            onChange={(next) =>
              router.replace(
                reportHref(next.courseId, tab, { section: next.section }),
              )
            }
          />
          <DownloadMenu course={course} section={section} />
          {/* Their groups go across the sections. */}
          {canManage && tab === "overview" && !section && (
            <MessageToMentors
              key={course.id}
              course={course}
              isOnlyCourse={courses.length === 1}
            />
          )}
        </div>
      </div>
      {tab === "overview" ? (
        <Overview key={key} courseId={course.id} section={section} />
      ) : (
        <StudentsTable key={key} courseId={course.id} section={section} />
      )}
    </div>
  );
}

function DownloadMenu({
  course,
  section,
}: {
  course: { id: string; title: string };
  section?: string;
}) {
  const utils = api.useUtils();
  const save = async (write: typeof saveCsv | typeof savePdf) => {
    try {
      await write(
        section ? `${course.title}, section ${section}` : course.title,
        await utils.reports.file.fetch({ courseId: course.id, section }),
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
