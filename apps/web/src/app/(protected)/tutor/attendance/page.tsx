"use client";

import dynamic from "next/dynamic";

import PageLoader from "@/components/loader/PageLoader";
import { useLook } from "@/lib/use-look";
import { api } from "@/trpc/react";
import AttendanceClient from "./_components/Attendancefilters";
import { AttendanceSkeleton } from "./_components/staff/AttendanceSkeleton";

const NewAttendance = dynamic(
  () => import("./_components/staff/AttendancePage"),
  { loading: () => <AttendanceSkeleton /> },
);

export default function AttendancePage() {
  return useLook() === "new" ? <NewAttendance /> : <TodayAttendance />;
}

function TodayAttendance() {
  const q = api.attendances.getAttendancePageData.useQuery();
  if (q.isLoading) return <PageLoader />;
  if (!q.data) {
    return <div>No attendance data found!</div>;
  }
  const { courses, role } = q.data;
  return (
    <div>
      <AttendanceClient courses={courses} role={role} />
    </div>
  );
}
