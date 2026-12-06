"use client";

import NoDataFound from "@/components/NoDataFound";
import PageLoader from "@/components/loader/PageLoader";
import { api } from "@/trpc/react";
import AttendanceClient from "./_components/Attendancefilters";

export default function AttendancePage() {
  const q = api.attendances.getAttendancePageData.useQuery();
  if (q.isLoading) return <PageLoader />;
  if (!q.data) {
    return <NoDataFound message="No attendance data found" />;
  }
  const { courses, role } = q.data;
  return <AttendanceClient courses={courses} role={role} />;
}
