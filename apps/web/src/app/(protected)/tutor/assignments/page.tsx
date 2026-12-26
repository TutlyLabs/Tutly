"use client";

import dynamic from "next/dynamic";

import {
  ListSkeleton,
  PageHeaderSkeleton,
} from "@/components/loader/Skeletons";
import NoDataFound from "@/components/NoDataFound";
import { useLook } from "@/lib/use-look";
import { api } from "@/trpc/react";
import AssignmentBoard from "@/app/(protected)/assignments/_components/AssignmentBoard";

import { ListSkeleton as NewListSkeleton } from "./_components/list/ListSkeleton";

const StaffAssignments = dynamic(
  () => import("./_components/list/StaffAssignments"),
  { loading: () => <NewListSkeleton /> },
);

export default function TutorAssignmentsPage() {
  return useLook() === "new" ? <StaffAssignments /> : <Board />;
}

function Board() {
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
