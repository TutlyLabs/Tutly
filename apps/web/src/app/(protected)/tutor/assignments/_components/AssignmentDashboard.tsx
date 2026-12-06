"use client";

import { Suspense } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/trpc/react";
import { Skeleton } from "@tutly/ui/skeleton";
import NoDataFound from "@/components/NoDataFound";

import MentorAssignmentBoard from "./MentorAssignmentBoard";
import { PageHeader } from "@tutly/ui/page-header";
import { Card } from "@tutly/ui/card";

const AssignmentDashboard = () => {
  const router = useRouter();

  const {
    data: dashboardData,
    isLoading,
    error,
  } = api.assignments.getAssignmentsDashboardData.useQuery();

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="space-y-2">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-3 w-64" />
        </div>
        <div className="bg-card rounded-xl border shadow-xs">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="flex items-center gap-3 border-b p-4 last:border-b-0"
            >
              <Skeleton className="size-9 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3 w-1/4" />
                <Skeleton className="h-3 w-1/3" />
              </div>
              <Skeleton className="h-8 w-24 rounded-md" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    if (error.data?.code === "FORBIDDEN") {
      router.push("/assignments");
      return null;
    }
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Submissions" />
        <Card>
          <NoDataFound
            message="Could not load the submissions dashboard"
            description="Refresh the page to try again."
          />
        </Card>
      </div>
    );
  }

  if (!dashboardData) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Submissions" />
        <Card>
          <NoDataFound message="No submissions data found" />
        </Card>
      </div>
    );
  }

  const { students, courses, currentUser } = dashboardData;

  if (!currentUser || !courses || !students) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Submissions" />
        <Card>
          <NoDataFound message="Sign in to view assignments" />
        </Card>
      </div>
    );
  }

  if (courses === null || courses.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Submissions" />
        <Card>
          <NoDataFound message="No courses available" />
        </Card>
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6">
          <div className="space-y-2">
            <Skeleton className="h-7 w-40" />
            <Skeleton className="h-3 w-64" />
          </div>
          <Skeleton className="h-8 w-48" />
          <div className="bg-card rounded-xl border shadow-xs">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="m-3 h-12 w-[calc(100%-1.5rem)]" />
            ))}
          </div>
        </div>
      }
    >
      <MentorAssignmentBoard
        courses={courses}
        students={students as any}
        role={currentUser.role}
        currentUser={currentUser}
      />
    </Suspense>
  );
};

export default AssignmentDashboard;
