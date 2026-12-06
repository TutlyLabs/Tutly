"use client";

import type { SessionUser } from "@/lib/auth";
import AssignmentPage from "./AssignmentPage";
import { api } from "@/trpc/react";
import { Skeleton } from "@tutly/ui/skeleton";
import NoDataFound from "@/components/NoDataFound";
import { PageHeader } from "@tutly/ui/page-header";
import { Card } from "@tutly/ui/card";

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
      },
      {
        placeholderData: (prev) =>
          prev?.assignment.id === assignmentId ? prev : undefined,
      },
    );

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-7 w-64 max-w-full" />
          <div className="flex gap-1.5 pt-2">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-5 w-24" />
          </div>
        </div>
        <Skeleton className="h-40 w-full rounded-xl" />
        <div className="space-y-3">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-56 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (!assignmentData) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Assignment" />
        <Card>
          <NoDataFound
            message="Assignment not found"
            description="It may have been removed, or you don't have access to it."
          />
        </Card>
      </div>
    );
  }

  const {
    assignment,
    assignments,
    notSubmittedMentees,
    isCourseAdmin,
    mentors,
    pagination,
  } = assignmentData;

  return (
    <AssignmentPage
      currentUser={currentUser}
      assignment={assignment}
      assignments={assignments}
      notSubmittedMentees={notSubmittedMentees}
      isCourseAdmin={isCourseAdmin}
      username={username ?? ""}
      mentors={mentors}
      pagination={pagination}
      isSandboxSubmissionEnabled={isSandboxSubmissionEnabled}
    />
  );
}
