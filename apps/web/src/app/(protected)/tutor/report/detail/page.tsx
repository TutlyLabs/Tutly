"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useLook } from "@/lib/use-look";
import PageLoader from "@/components/loader/PageLoader";
import { api } from "@/trpc/react";
import Report from "./_components/Report";

/** In the new look the reports are one place. */
export default function CourseReportPage() {
  const sp = useSearchParams();
  const look = useLook();
  const id = sp.get("id");
  const isCourse = id !== null && id !== "all";
  return look === "new" ? (
    <Navigate
      to={isCourse ? `/tutor/report?id=${id}&tab=students` : "/tutor/report"}
    />
  ) : (
    <TodayCourseReportPage />
  );
}

function TodayCourseReportPage() {
  const courseId = useSearchParams().get("id") ?? "";
  const q = api.report.getReportPageData.useQuery({ courseId });
  if (q.isLoading) return <PageLoader />;
  if (q.error) return <Navigate to="/404" />;
  if (!q.data) return <div>No report data found!</div>;
  const { courseId: id, courses, isMentor } = q.data;
  return <Report isMentor={isMentor} allCourses={courses} courseId={id} />;
}
