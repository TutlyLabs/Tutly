"use client";

import {
  ListSkeleton,
  PageHeaderSkeleton,
} from "@/components/loader/Skeletons";
import NoDataFound from "@/components/NoDataFound";
import { PullToRefresh } from "@/components/native/PullToRefresh";
import { api } from "@/trpc/react";
import AssignmentBoard from "./_components/AssignmentBoard";

export default function AssignmentsPage() {
  const q = api.assignments.getAssignmentsPageData.useQuery();

  if (q.isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeaderSkeleton />
        <ListSkeleton rows={6} />
      </div>
    );
  }
  if (!q.data) {
    return <NoDataFound message="No assignments available" />;
  }

  const { courses, assignments } = q.data;

  return (
    <PullToRefresh onRefresh={() => q.refetch()}>
      {!courses || courses.length === 0 ? (
        <NoDataFound message="No courses available" />
      ) : (
        <AssignmentBoard
          reviewed={true}
          courses={courses}
          assignments={assignments}
        />
      )}
    </PullToRefresh>
  );
}
