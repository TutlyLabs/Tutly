"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import PageLoader from "@/components/loader/PageLoader";
import { api } from "@/trpc/react";
import NoDataFound from "@/components/NoDataFound";
import { Card } from "@tutly/ui/card";
import { PageHeader } from "@tutly/ui/page-header";
import Report from "./_components/Report";

export default function CourseReportPage() {
  const courseId = useSearchParams().get("id") ?? "";
  const q = api.report.getReportPageData.useQuery({ courseId });
  if (q.isLoading) return <PageLoader />;
  if (q.error) return <Navigate to="/404" />;
  if (!q.data)
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Report" />
        <Card>
          <NoDataFound message="No report data found" />
        </Card>
      </div>
    );
  const { courseId: id, courses, isMentor } = q.data;
  return <Report isMentor={isMentor} allCourses={courses} courseId={id} />;
}
