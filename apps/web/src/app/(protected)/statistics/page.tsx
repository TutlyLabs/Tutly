"use client";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import NoDataFound from "@/components/NoDataFound";
import PageLoader from "@/components/loader/PageLoader";
import { useLook } from "@/lib/use-look";
import { api } from "@/trpc/react";

/** In the new look a course says it all, and the reports do for staff. */
export default function StatisticsPage() {
  const { user } = useAuthSession();
  const look = useLook();
  if (look !== "new") return <TodayStatisticsPage />;
  if (!user) return <PageLoader />;
  return (
    <Navigate to={user.role === "STUDENT" ? "/courses" : "/tutor/report"} />
  );
}

function TodayStatisticsPage() {
  const q = api.courses.getAllCourses.useQuery();
  if (q.isLoading) return <PageLoader />;
  const first = q.data?.[0];
  if (first) return <Navigate to={`/statistics/detail?id=${first.id}`} />;
  return (
    <div className="flex h-screen items-center justify-center">
      <NoDataFound message="Oops! No enrolled courses found" />
    </div>
  );
}
