"use client";

import { useHeading } from "@/components/shell/heading";
import { api } from "@/trpc/react";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";

import { CourseSkeleton } from "../../../_components/student/CourseSkeleton";
import { ClassForm } from "./ClassForm";

/** Loads what the form starts with. Without `classId` it is a new class. */
export function ClassFormPage({
  courseId,
  classId,
}: {
  courseId: string;
  classId?: string;
}) {
  useHeading(
    classId ? "Edit class" : "New class",
    classId
      ? `/courses/class?id=${courseId}&classId=${classId}`
      : `/courses/detail?id=${courseId}`,
  );
  const course = api.staffCourses.page.useQuery({ courseId });
  const details = api.classes.getClassDetails.useQuery(
    { id: classId ?? "" },
    { enabled: Boolean(classId), refetchOnWindowFocus: false },
  );
  if (course.isError || details.isError) {
    return (
      <LoadError
        onRetry={() => {
          void course.refetch();
          if (classId) void details.refetch();
        }}
      />
    );
  }
  if (!course.data || (classId && !details.data)) return <CourseSkeleton />;
  if (!course.data.canManage) {
    return (
      <EmptyState thing="books" title="This course is not yours">
        Somebody else runs it.
      </EmptyState>
    );
  }
  return <ClassForm course={course.data} existing={details.data} />;
}
