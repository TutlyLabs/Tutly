"use client";

import {
  ListSkeleton,
  PageHeaderSkeleton,
} from "@/components/loader/Skeletons";
import NoDataFound from "@/components/NoDataFound";
import { api } from "@/trpc/react";
import AssignmentBoard from "@/app/(protected)/assignments/_components/AssignmentBoard";

export default function TutorAssignmentsPage() {
  const q = api.assignments.getBoardCourses.useQuery();

  if (q.isLoading) {
    return (
      <div className="mx-auto w-full max-w-7xl space-y-4">
        <PageHeaderSkeleton />
        <ListSkeleton rows={6} />
      </div>
    );
  }
  if (!q.data) {
    return (
      <div className="mt-20 p-4 text-center font-semibold">
        <NoDataFound message="No Assignments available" />
      </div>
    );
  }

  if (q.data.length === 0) {
    return (
      <div className="mt-20 p-4 text-center font-semibold">
        <NoDataFound message="No Course available" />
      </div>
    );
  }

  return <AssignmentBoard courses={q.data} />;
}
