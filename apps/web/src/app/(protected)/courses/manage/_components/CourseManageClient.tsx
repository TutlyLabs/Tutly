"use client";

import type { SessionUser } from "@/lib/auth";
import UsersTable from "./UsersTable";
import { api } from "@/trpc/react";
import { ShieldAlert } from "lucide-react";

import { EmptyState } from "@tutly/ui/empty-state";
import { Skeleton } from "@tutly/ui/skeleton";
import { PageHeader } from "@tutly/ui/page-header";
import { Card } from "@tutly/ui/card";

interface Props {
  courseId: string;
  currentUser: SessionUser;
}

export default function CourseManageClient({ courseId, currentUser }: Props) {
  const { data: usersData, isLoading } =
    api.courses.getCourseManagementUsers.useQuery({
      courseId,
    });

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="space-y-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div className="bg-card divide-y rounded-xl border shadow-xs">
          <div className="p-4">
            <Skeleton className="h-9 w-72 max-w-full" />
          </div>
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <Skeleton className="size-8 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-1/4" />
                <Skeleton className="h-3 w-1/3" />
              </div>
              <Skeleton className="h-8 w-20" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!usersData) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Manage students" />
        <Card>
          <EmptyState
            icon={<ShieldAlert />}
            title="Could not load this course"
            description="The course management data failed to load, or you do not have access to it."
          />
        </Card>
      </div>
    );
  }

  return <UsersTable users={usersData} courseId={courseId} />;
}
