"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { Navigate } from "@/components/auth/Navigate";
import { FullPageSpinnerSkeleton } from "@/components/loader/Skeletons";
import { Button } from "@tutly/ui/button";
import { PageHeader } from "@tutly/ui/page-header";
import { ScrollArea, ScrollBar } from "@tutly/ui/scroll-area";
import { api } from "@/trpc/react";

import StudentStats from "../../tutor/statistics/_components/studentStats";
import { Skeleton } from "@tutly/ui/skeleton";

export default function StatisticsDetailPage() {
  const courseId = useSearchParams().get("id") ?? "";
  const q = api.courses.getAllCourses.useQuery();

  if (!courseId) return <Navigate to="/404" />;
  if (q.isLoading) return <FullPageSpinnerSkeleton />;
  const courses = q.data ?? [];
  const hasAccess = courses.some((c) => c.id === courseId);
  if (!hasAccess) return <Navigate to="/404" />;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Statistics"
        description="Your progress across enrolled courses."
      />

      <ScrollArea className="-mx-4 sm:mx-0">
        <div className="flex items-center gap-2 px-4 pb-2 sm:px-0">
          {courses.map((course) => {
            const active = course.id === courseId;
            return (
              <Button
                key={course.id}
                asChild
                size="sm"
                variant={active ? "default" : "outline"}
                className="rounded-full"
              >
                <Link
                  href={`/statistics/detail?id=${course.id}`}
                  aria-current={active ? "page" : undefined}
                >
                  {course.title}
                </Link>
              </Button>
            );
          })}
        </div>
        <ScrollBar orientation="horizontal" className="hidden" />
      </ScrollArea>

      <Suspense key={courseId} fallback={<StatisticsLoadingSkeleton />}>
        <StudentStats courseId={courseId} />
      </Suspense>
    </div>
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
