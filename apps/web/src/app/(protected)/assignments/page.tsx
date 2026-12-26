"use client";

import dynamic from "next/dynamic";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { ListSkeleton } from "@/components/loader/Skeletons";
import NoDataFound from "@/components/NoDataFound";
import { useLook } from "@/lib/use-look";
import { api } from "@/trpc/react";
import { Skeleton } from "@tutly/ui/skeleton";
import AssignmentBoard from "./_components/AssignmentBoard";
import { AssignmentsSkeleton } from "./_components/student/AssignmentsSkeleton";

const StudentAssignments = dynamic(
  () => import("./_components/student/StudentAssignments"),
  { loading: () => <AssignmentsSkeleton /> },
);

export default function AssignmentsPage() {
  const { user } = useAuthSession();
  const isNew = useLook() === "new";
  return isNew && user?.role === "STUDENT" ? (
    <StudentAssignments />
  ) : (
    <TodayAssignments />
  );
}

function TodayAssignments() {
  const q = api.assignments.getBoardCourses.useQuery();

  if (q.isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 sm:gap-5">
        <Skeleton className="h-[160px] rounded-2xl sm:h-[170px]" />
        <Skeleton className="h-12 rounded-full sm:h-9" />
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
