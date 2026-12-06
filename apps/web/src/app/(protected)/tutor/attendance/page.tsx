"use client";

import NoDataFound from "@/components/NoDataFound";
import PageLoader from "@/components/loader/PageLoader";
import { api } from "@/trpc/react";
import AttendanceClient from "./_components/Attendancefilters";
import { PageHeader } from "@tutly/ui/page-header";
import { Card } from "@tutly/ui/card";

export default function AttendancePage() {
  const q = api.attendances.getAttendancePageData.useQuery();
  if (q.isLoading) return <PageLoader />;
  if (!q.data) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Attendance" />
        <Card>
          <NoDataFound message="No attendance data found" />
        </Card>
      </div>
    );
  }
  const { courses, role } = q.data;
  return <AttendanceClient courses={courses} role={role} />;
}
