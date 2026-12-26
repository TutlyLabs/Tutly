"use client";

import { Navigate } from "@/components/auth/Navigate";
import { useHeading } from "@/components/shell/heading";
import { ALL_WORK } from "@/components/teach/work-links";
import { api } from "@/trpc/react";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";

import { OneSkeleton } from "../one/OneSkeleton";
import { AssignmentForm } from "./AssignmentForm";

const PAGE = "mx-auto max-w-[73.5rem]";

/** A new assignment in a course, for one of its classes if that is known. */
export function NewAssignmentPage({
  courseId,
  classId,
}: {
  courseId: string;
  classId: string | null;
}) {
  useHeading("New assignment", `${ALL_WORK}?course=${courseId}`);
  return <WithCourse courseId={courseId} classId={classId} />;
}

export function EditAssignmentPage({ id }: { id: string }) {
  useHeading("Edit assignment", `/assignments/detail?id=${id}`);
  const { data, isError, refetch } = api.staffWork.one.useQuery(
    { assignmentId: id },
    // A new copy would replace what is being typed.
    { staleTime: Infinity, refetchOnWindowFocus: false },
  );
  if (data) {
    const { mode } = data;
    if (mode === "CODE") return <Navigate to={`/exercises/edit?id=${id}`} />;
    return (
      <WithCourse
        courseId={data.course.id}
        classId={data.class?.id ?? null}
        existing={{ ...data, mode }}
      />
    );
  }
  return isError ? (
    <LoadError onRetry={() => void refetch()} className={PAGE} />
  ) : (
    <OneSkeleton />
  );
}

function WithCourse({
  courseId,
  ...props
}: { courseId: string } & Omit<
  React.ComponentProps<typeof AssignmentForm>,
  "course"
>) {
  const { data, isError, refetch } = api.staffCourses.page.useQuery(
    { courseId },
    { refetchOnWindowFocus: false },
  );
  if (!data)
    return isError ? (
      <LoadError onRetry={() => void refetch()} className={PAGE} />
    ) : (
      <OneSkeleton />
    );
  if (!data.canManage)
    return (
      <EmptyState
        thing="books"
        title="This course is not yours"
        className={PAGE}
      >
        Somebody else runs it.
      </EmptyState>
    );
  return <AssignmentForm course={data} {...props} />;
}
