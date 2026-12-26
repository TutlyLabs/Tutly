"use client";

import { useState } from "react";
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

import type { Chosen } from "./CourseChoice";
import { CourseChoice } from "./CourseChoice";
import { DepartmentOverview, DepartmentStudents } from "./Department";
import { courseTable, departmentTable, saveCsv, savePdf } from "./download";
import type { ReportTab } from "./hrefs";
import { departmentHref, reportHref } from "./hrefs";
import { MessageToMentors } from "./MessageToMentors";
import { Overview } from "./Overview";
import { ReportSkeleton } from "./ReportSkeleton";
import type { Sort } from "./SortHead";
import { StudentsTable } from "./StudentsTable";

const NONE: string[] = [];

export function ReportsPage({
  chosen,
  chosenSection,
  chosenDepartment,
  tab,
}: {
  /**
   * From the address. Without one a head begins with the department, everybody
   * else with the course that has the most students.
   */
  chosen: string | null;
  chosenSection: string | null;
  chosenDepartment: string | null;
  tab: ReportTab;
}) {
  const router = useRouter();
  const utils = api.useUtils();
  const [sort, setSort] = useState<Sort>();
  const open = (next: Chosen) =>
    router.replace(
      "department" in next
        ? departmentHref(next.department, tab)
        : reportHref(next.courseId, tab, { section: next.section }),
    );
  const canManage = useCan("course", "update");
  const { data: courses, isError, refetch } = api.staffCourses.list.useQuery();
  const heads = api.reports.departments.useQuery();
  // Without an answer the courses still work.
  const departments = heads.data ?? (heads.isError ? NONE : undefined);
  if (!courses || !departments) {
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
  const department =
    departments.find((name) => name === chosenDepartment) ??
    (chosen ? undefined : departments[0]);
  if (department) {
    return (
      <div className="mx-auto max-w-[73.5rem]">
        <PhoneTitle>Reports</PhoneTitle>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <TabRow<ReportTab>
            label="Parts of the report"
            value={tab}
            onChange={(next) =>
              router.replace(departmentHref(department, next))
            }
            tabs={[
              { name: "overview", label: "Overview" },
              { name: "students", label: "Students" },
            ]}
          />
          <div className="flex min-w-0 flex-wrap gap-2 max-md:w-full max-md:*:flex-1">
            <CourseChoice
              courses={courses}
              departments={departments}
              chosen={{ department }}
              onChange={open}
            />
            <DownloadMenu
              save={async (as) =>
                (as === "csv" ? saveCsv : savePdf)(
                  department,
                  departmentTable(
                    await utils.reports.departmentFile.fetch({ department }),
                  ),
                )
              }
            />
          </div>
        </div>
        {tab === "overview" ? (
          <DepartmentOverview key={department} department={department} />
        ) : (
          <DepartmentStudents key={department} department={department} />
        )}
      </div>
    );
  }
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
            departments={departments}
            chosen={{ courseId: course.id, section }}
            onChange={open}
          />
          <DownloadMenu
            save={async (as) =>
              (as === "csv" ? saveCsv : savePdf)(
                section ? `${course.title}, section ${section}` : course.title,
                courseTable(
                  await utils.reports.file.fetch({
                    courseId: course.id,
                    section,
                    sort: tab === "students" ? sort : undefined,
                  }),
                ),
              )
            }
          />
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
        <StudentsTable
          key={key}
          courseId={course.id}
          section={section}
          sort={sort}
          onSort={setSort}
        />
      )}
    </div>
  );
}

type FileKind = "csv" | "pdf";

function DownloadMenu({ save }: { save: (as: FileKind) => Promise<void> }) {
  const start = async (as: FileKind) => {
    try {
      await save(as);
    } catch (error) {
      toast.failed("make the file", error, () => start(as));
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
        <DropdownMenuItem onSelect={() => void start("csv")}>
          For a spreadsheet (.csv)
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void start("pdf")}>
          To print (.pdf)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
