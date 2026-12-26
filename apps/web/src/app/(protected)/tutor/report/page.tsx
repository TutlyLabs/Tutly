"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import PageLoader from "@/components/loader/PageLoader";
import { useLook } from "@/lib/use-look";
import { api } from "@/trpc/react";

import { ReportsPage } from "./_components/ReportsPage";

const TABS = ["students", "outcomes"] as const;

export default function ReportPage() {
  const sp = useSearchParams();
  if (useLook() === "new") {
    return (
      <ReportsPage
        chosen={sp.get("id")}
        tab={TABS.find((name) => name === sp.get("tab")) ?? "overview"}
      />
    );
  }
  return <CourseReports />;
}

function CourseReports() {
  const q = api.courses.checkUserEnrolledCourses.useQuery();
  if (q.isLoading) return <PageLoader />;
  if (!q.data?.hasEnrolledCourses) {
    return <Navigate to="/instructor/no-courses" />;
  }
  return <Navigate to="/tutor/report/detail?id=all" />;
}
