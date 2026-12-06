"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { Navigate } from "@/components/auth/Navigate";
import PageLoader from "@/components/loader/PageLoader";
import { api } from "@/trpc/react";
import { CalendarDays, Users } from "lucide-react";

import NoDataFound from "@/components/NoDataFound";
import { Card } from "@tutly/ui/card";
import { PageHeader } from "@tutly/ui/page-header";
import { Barchart } from "../_components/barchart";
import { Linechart } from "../_components/linechart";
import { Piechart } from "../_components/piechart";
import Header from "../_components/header";
import StudentStats from "../_components/studentStats";
import TabView from "../_components/TabView";
import { EvaluationStats } from "../_components/evaluationStats";
import { Skeleton } from "@tutly/ui/skeleton";
import MenteeCount from "../_components/MenteeCount";

export default function StatisticsDetailPage() {
  const sp = useSearchParams();
  const courseId = sp.get("id") ?? "";
  const mentorUsername = sp.get("mentor") ?? undefined;
  const studentUsername = sp.get("student") ?? undefined;

  const q = api.statistics.getStatisticsPageData.useQuery({
    courseId,
    mentorUsername,
    studentUsername,
  });
  if (q.isLoading) return <PageLoader />;
  if (q.isError) return <Navigate to="/" />;
  if (!q.data)
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Statistics" />
        <Card>
          <NoDataFound message="No statistics found for this course" />
        </Card>
      </div>
    );

  const {
    courseId: id,
    mentorUsername: mentor,
    studentUsername: student,
    userRole,
    username,
  } = q.data;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Statistics"
        description={
          student
            ? `Progress for @${student}.`
            : mentor
              ? `Submissions, evaluations and attendance for @${mentor}'s mentees.`
              : "Submissions, evaluations and attendance by course."
        }
      />
      <Header courseId={id} userRole={userRole} username={username} />
      {student ? (
        <Suspense fallback={<StatisticsLoadingSkeleton />}>
          <StudentStats courseId={id} studentUsername={student} />
        </Suspense>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <Suspense fallback={<ChartSkeleton />}>
                <Piechart courseId={id} mentorUsername={mentor} />
              </Suspense>
            </div>
            <div className="grid grid-cols-2 gap-4 lg:col-span-2 lg:grid-cols-1">
              <MetricCard label="Total students" icon={<Users />}>
                <MenteeCount courseId={id} mentorUsername={mentor} />
              </MetricCard>
              <MetricCard label="Total sessions" icon={<CalendarDays />}>
                13
              </MetricCard>
            </div>
            <div className="lg:col-span-6">
              <Suspense fallback={<ChartSkeleton />}>
                <Linechart courseId={id} mentorUsername={mentor} />
              </Suspense>
            </div>
            <div className="lg:col-span-8">
              <Suspense fallback={<ChartSkeleton />}>
                <Barchart courseId={id} mentorUsername={mentor} />
              </Suspense>
            </div>
            <div className="lg:col-span-4">
              <Suspense fallback={<ChartSkeleton />}>
                <EvaluationStats courseId={id} mentorUsername={mentor} />
              </Suspense>
            </div>
          </div>
          <Suspense fallback={<TabViewLoadingSkeleton />}>
            <TabView
              mentorName={mentor || ""}
              menteeName={student || ""}
              courseId={id}
              userRole={userRole}
            />
          </Suspense>
        </>
      )}
    </div>
  );
}

function MetricCard({
  label,
  icon,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card className="flex h-full flex-col justify-between gap-3 p-4 sm:p-5">
      <div className="bg-primary/10 text-primary grid size-9 place-items-center rounded-lg [&_svg]:size-5">
        {icon}
      </div>
      <div>
        <p className="text-2xl font-semibold tabular-nums">{children}</p>
        <p className="text-muted-foreground text-sm">{label}</p>
      </div>
    </Card>
  );
}

function StatisticsLoadingSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-[300px] w-full rounded-xl" />
        <Skeleton className="h-[300px] w-full rounded-xl" />
        <Skeleton className="h-[300px] w-full rounded-xl" />
      </div>
      <Skeleton className="h-[280px] w-full rounded-xl" />
    </div>
  );
}

function ChartSkeleton() {
  return <Skeleton className="h-[300px] w-full rounded-xl" />;
}

function TabViewLoadingSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-9 w-full sm:w-[400px]" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {[...Array(6)].map((_, i) => (
          <Skeleton key={i} className="h-[120px] w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}
