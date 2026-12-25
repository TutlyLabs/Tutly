"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight, Plus } from "lucide-react";

import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { useCan } from "@/lib/permissions/client";
import { plural } from "@/lib/plural";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { Parts } from "@tutly/ui/parts";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@tutly/ui/tabs";

import { RowsSkeleton } from "../student/CourseSkeleton";
import { NewCourseDialog } from "./NewCourseDialog";

type StaffCourse = RouterOutputs["staffCourses"]["list"][number];

export default function StaffCourses() {
  const { data, isError, refetch } = api.staffCourses.list.useQuery();
  const canCreate = useCan("course", "create");
  const [adding, setAdding] = useState(
    useSearchParams().get("modal") === "create",
  );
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
            The instructor of a course chooses who you look after.
          </EmptyState>
        )}
        {dialog}
      </div>
    );
  }
  return (
    <Tabs
      defaultValue={running.length > 0 ? "running" : "older"}
      className="mx-auto max-w-[73.5rem]"
    >
      <h1 className="mb-3 text-[1.375rem] leading-tight font-[650] tracking-[-0.035em] md:hidden">
        Courses
      </h1>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <TabsList>
          <Tab value="running" label="Running" count={running.length} />
          {older.length > 0 && (
            <Tab value="older" label="Older" count={older.length} />
          )}
        </TabsList>
        {canCreate && (
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus />
            New course
          </Button>
        )}
      </div>
      <TabsContent value="running" className="mt-0">
        <CourseRows courses={running} />
      </TabsContent>
      <TabsContent value="older" className="mt-0">
        <CourseRows courses={older} />
      </TabsContent>
      {dialog}
    </Tabs>
  );
}

const Tab = ({
  value,
  label,
  count,
}: {
  value: string;
  label: string;
  count: number;
}) => (
  <TabsTrigger value={value} className="gap-1.5">
    {label}
    <span className="font-normal opacity-70">{count}</span>
  </TabsTrigger>
);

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
