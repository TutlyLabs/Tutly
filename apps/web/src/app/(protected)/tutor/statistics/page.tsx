"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import NoDataFound from "@/components/NoDataFound";
import PageLoader from "@/components/loader/PageLoader";
import { api } from "@/trpc/react";
import { Card } from "@tutly/ui/card";
import { PageHeader } from "@tutly/ui/page-header";

export default function StatisticsPage() {
  const sp = useSearchParams();
  const q = api.courses.getAllCourses.useQuery();
  if (q.isLoading) return <PageLoader />;
  const first = q.data?.[0];
  if (first) {
    const params = new URLSearchParams(sp);
    params.set("id", first.id);
    return <Navigate to={`/tutor/statistics/detail?${params.toString()}`} />;
  }
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Statistics"
        description="Submissions, evaluations and attendance by course."
      />
      <Card>
        <NoDataFound
          message="No enrolled courses found"
          description="Statistics appear here once a course is available."
        />
      </Card>
    </div>
  );
}
