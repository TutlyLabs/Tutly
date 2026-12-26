"use client";

import { runsCourses } from "@tutly/auth/roles";
import { useMemo } from "react";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { api } from "@/trpc/react";

import { AttendanceSkeleton } from "./AttendanceSkeleton";
import { toOverview } from "./overview";
import { NoClassYet, OverviewError, StaffAttendance } from "./StaffAttendance";

export default function AttendancePage() {
  const { user } = useAuthSession();
  const { data, isError, refetch } = api.attendances.overview.useQuery();
  const overview = useMemo(() => data && toOverview(data), [data]);
  const canAdd = runsCourses(user?.role);

  if (!overview)
    return isError ? (
      <OverviewError onRetry={() => void refetch()} />
    ) : (
      <AttendanceSkeleton />
    );
  if (overview.classes.length === 0) return <NoClassYet canAdd={canAdd} />;
  return <StaffAttendance overview={overview} canAdd={canAdd} />;
}
