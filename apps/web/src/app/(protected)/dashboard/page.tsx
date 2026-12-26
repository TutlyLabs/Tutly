"use client";

import dynamic from "next/dynamic";
import { useQueryClient } from "@tanstack/react-query";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import { PullToRefresh } from "@/components/native/PullToRefresh";
import type { SessionUser } from "@/lib/auth";
import { useCan } from "@/lib/permissions/client";
import { useHasPlan } from "@/lib/planner/PlannerProvider";
import { useLook } from "@/lib/use-look";

import Dashboard from "./_components/dashboard";
import { StaffHomeSkeleton } from "./_components/home/StaffHomeSkeleton";
import { StudentHomeSkeleton } from "./_components/home/StudentHomeSkeleton";
import { TodayPageSkeleton } from "./_components/today/TodayPageSkeleton";

const InstructorHome = dynamic(
  () => import("./_components/home/InstructorHome"),
  { loading: () => <StaffHomeSkeleton /> },
);

const MentorHome = dynamic(() => import("./_components/home/MentorHome"), {
  loading: () => <StaffHomeSkeleton />,
});
const StudentHome = dynamic(() => import("./_components/home/StudentHome"), {
  loading: () => <StudentHomeSkeleton />,
});

const TodayPage = dynamic(() => import("./_components/today/TodayPage"), {
  loading: () => <TodayPageSkeleton />,
});

/** The plan of a student is private, so staff see the course instead. */
function HomeOfStudent() {
  return useHasPlan() ? <TodayPage /> : <StudentHome />;
}

const NEW_HOMES: Partial<Record<SessionUser["role"], React.ComponentType>> = {
  STUDENT: HomeOfStudent,
  MENTOR: MentorHome,
  INSTRUCTOR: InstructorHome,
  ADMIN: InstructorHome,
};

export default function DashboardPage() {
  const { user } = useAuthSession();
  const queryClient = useQueryClient();
  // `organization:list` is granted to SUPER_ADMIN alone.
  const isSuperAdmin = useCan("organization", "list");
  const look = useLook();

  if (!user) return null;
  if (isSuperAdmin) return <Navigate to="/super-admin" />;

  const NewHome = look === "new" ? NEW_HOMES[user.role] : undefined;
  return (
    <PullToRefresh onRefresh={() => queryClient.invalidateQueries()}>
      {NewHome ? (
        <NewHome />
      ) : (
        <Dashboard name={user.name} currentUser={user} />
      )}
    </PullToRefresh>
  );
}
