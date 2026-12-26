"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight, Plus } from "lucide-react";

import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { useCan, useKeepsRight } from "@/lib/permissions/client";
import { plural } from "@/lib/plural";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { Parts } from "@tutly/ui/parts";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";

import { CollegeTabs } from "../../../tutor/manage-users/_components/college/CollegeTabs";
import { RowsSkeleton } from "../student/CourseSkeleton";
import { NewCourseDialog } from "./NewCourseDialog";

type StaffCourse = RouterOutputs["staffCourses"]["list"][number];

export default function StaffCourses() {
  const { data, isError, refetch } = api.staffCourses.list.useQuery();
  const mayCreate = useCan("course", "create");
  const keepsCreating = useKeepsRight("instructors_make_courses");
  const canCreate = mayCreate && keepsCreating;
  const params = useSearchParams();
  const [adding, setAdding] = useState(params.get("modal") === "create");
  if (!data) {
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <div className="mx-auto max-w-[73.5rem]" aria-busy>
        <RowsSkeleton rows={4} />
      </div>
    );
  }
  const running = data.filter(({ isOver }) => !isOver);
  const older = data.filter(({ isOver }) => isOver);
  const isOlder =
    older.length > 0 && (params.get("tab") === "older" || running.length === 0);
  const dialog = canCreate && (
    <NewCourseDialog open={adding} onOpenChange={setAdding} />
  );

  if (data.length === 0) {
    return (
      <div className="mx-auto max-w-[73.5rem]">
        {canCreate ? (
          <Section title="First steps" className="mt-0 max-w-[51.5rem]">
            <Rows>
              <Row
                lead={
                  <RowMark>
                    <Plus aria-hidden />
                  </RowMark>
                }
                title="New course"
                facts="A name is enough"
              >
                <Button onClick={() => setAdding(true)}>Start</Button>
              </Row>
            </Rows>
          </Section>
        ) : (
          <EmptyState thing="books" title="No course yet">
            {mayCreate
              ? "The admin of your college makes the courses."
              : "The instructor of a course chooses who you look after."}
          </EmptyState>
        )}
        {dialog}
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <h1 className="mb-3 text-[1.375rem] leading-tight font-[650] tracking-[-0.035em] md:hidden">
        Courses
      </h1>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <CollegeTabs value={isOlder ? "older" : "running"} />
        {canCreate && (
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus />
            New course
          </Button>
        )}
      </div>
      <CourseRows courses={isOlder ? older : running} />
      {dialog}
    </div>
  );
}

function CourseRows({ courses }: { courses: StaffCourse[] }) {
  if (courses.length === 0) {
    return (
      <EmptyState thing="books" title="No course is running">
        A course that is finished stands under Older.
      </EmptyState>
    );
  }
  return (
    <Rows>
      {courses.map((course) => (
        <li key={course.id}>
          <Link
            href={`/courses/detail?id=${course.id}`}
            className="group flex items-center gap-3 rounded-lg py-3.25 md:gap-3.5"
          >
            <SubjectLogo course={course.title} image={course.image} />
            <span className="min-w-0 flex-1">
              <span className="text-item line-clamp-2 underline-offset-4 group-hover:underline">
                {course.title}
              </span>
              <CourseNumbers course={course} />
            </span>
            {!course.isOpen && <Badge variant="secondary">Not open yet</Badge>}
            <ChevronRight
              className="text-muted-foreground size-4.5 shrink-0"
              aria-hidden
            />
          </Link>
        </li>
      ))}
    </Rows>
  );
}

/** "52 classes, 545 students, 4 mentors", or the own group of a mentor. */
export function CourseNumbers({ course }: { course: StaffCourse }) {
  const { classes, students, mentors, ownStudents } = course;
  return (
    <Parts className="text-muted-foreground text-small">
      {classes > 0 ? plural(classes, "class", "classes") : "No classes yet"}
      {ownStudents !== null
        ? `Your group, ${ownStudents} of ${plural(students, "student")}`
        : students > 0
          ? plural(students, "student")
          : "No students yet"}
      {ownStudents === null && mentors > 0 && plural(mentors, "mentor")}
    </Parts>
  );
}
