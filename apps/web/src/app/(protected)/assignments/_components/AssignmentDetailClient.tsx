"use client";

import { Navigate } from "@/components/auth/Navigate";
import type { SessionUser } from "@/lib/auth";
import AssignmentPage from "./AssignmentPage";
import { api } from "@/trpc/react";
import { Skeleton } from "@tutly/ui/skeleton";

interface Props {
  assignmentId: string;
  currentUser: SessionUser;
  searchParams: { [key: string]: string | string[] | undefined };
  isSandboxSubmissionEnabled: boolean;
}

export default function AssignmentDetailClient({
  assignmentId,
  currentUser,
  searchParams,
  isSandboxSubmissionEnabled,
}: Props) {
  const username = searchParams.username as string | undefined;
  const page = parseInt((searchParams.page as string) || "1");
  const limit = parseInt((searchParams.limit as string) || "10");
  const selectedMentor = searchParams.mentor as string | undefined;
  const searchQuery = (searchParams.search as string) || "";

  const { data: assignmentData, isLoading } =
    api.assignments.getAssignmentDetailData.useQuery(
      {
        assignmentId,
        username,
        page,
        limit,
        selectedMentor,
        searchQuery,
        compact: true,
      },
      {
        placeholderData: (prev) =>
          prev?.assignment.id === assignmentId ? prev : undefined,
      },
    );

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-7xl space-y-6">
        {/* Assignment Header */}
        <div className="space-y-4">
          <Skeleton className="h-7 w-64 max-w-full" />
          <Skeleton className="h-6 w-96 max-w-full" />
        </div>

        {/* Assignment Content */}
        <div className="space-y-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>

        {/* Assignment Details */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
          <div className="space-y-3">
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
      </div>
    );
  }

  if (!assignmentData) {
    return <div>Assignment not found or you don&apos;t have access to it.</div>;
  }

  const { assignment, assignments, isCourseAdmin, mentors, pagination } =
    assignmentData;

  if (assignment.submissionMode === "CODE")
    return (
      <Navigate
        to={`/exercises/${currentUser.role === "STUDENT" ? "solve" : "results"}?id=${assignmentId}`}
      />
    );

  return (
    <AssignmentPage
      currentUser={currentUser}
      assignment={assignment}
      assignments={assignments}
      isCourseAdmin={isCourseAdmin}
      username={username ?? ""}
      mentors={mentors}
      pagination={pagination}
      isSandboxSubmissionEnabled={isSandboxSubmissionEnabled}
    />
  );
}
