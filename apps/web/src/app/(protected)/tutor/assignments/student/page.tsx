"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import PageLoader from "@/components/loader/PageLoader";
import NoDataFound from "@/components/NoDataFound";
import { api } from "@/trpc/react";
import StudentWiseAssignments from "../_components/StudentWiseAssignments";
import { PageHeader } from "@tutly/ui/page-header";
import { Card } from "@tutly/ui/card";

export default function StudentAssignmentsPage() {
  const userId = useSearchParams().get("id") ?? "";
  const q = api.assignments.getTutorStudentAssignmentsData.useQuery({ userId });

  if (q.isLoading) return <PageLoader />;
  // FORBIDDEN means a student landed here; NOT_FOUND means the mentee is unknown.
  if (q.error) {
    return (
      <Navigate
        to={
          q.error.data?.code === "FORBIDDEN"
            ? "/assignments"
            : "/tutor/assignments/submissions"
        }
      />
    );
  }
  if (!q.data) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Assignments" />
        <Card>
          <NoDataFound message="No assignments found" />
        </Card>
      </div>
    );
  }

  const { courses, sortedAssignments, userId: studentId, student } = q.data;

  return (
    <StudentWiseAssignments
      courses={courses}
      assignments={sortedAssignments}
      userId={studentId}
      student={student}
    />
  );
}
