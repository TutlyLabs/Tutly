"use client";

import { Navigate } from "@/components/auth/Navigate";
import NoDataFound from "@/components/NoDataFound";
import PageLoader from "@/components/loader/PageLoader";
import { api } from "@/trpc/react";
import { Card } from "@tutly/ui/card";
import { PageHeader } from "@tutly/ui/page-header";

export default function StatisticsPage() {
  const q = api.courses.getAllCourses.useQuery();
  if (q.isLoading) return <PageLoader />;
  const first = q.data?.[0];
  if (first) return <Navigate to={`/statistics/detail?id=${first.id}`} />;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Statistics"
        description="Your progress across enrolled courses."
      />
      <Card>
        <NoDataFound
          message="No enrolled courses found"
          description="Statistics appear here once you are enrolled in a course."
        />
      </Card>
    </div>
  );
}
