"use client";

import dynamic from "next/dynamic";
import { useQueryClient } from "@tanstack/react-query";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import { PullToRefresh } from "@/components/native/PullToRefresh";
import { useCan } from "@/lib/permissions/client";
import { currentLook, useLook } from "@/lib/use-look";

import { HomeSkeleton } from "./_components/home/HomeSkeleton";

const loadToday = () => import("./_components/dashboard");
const loadHome = () => import("./_components/home/StudentHome");
if (typeof window !== "undefined") {
  void (currentLook() === "new" ? loadHome() : loadToday());
}

const Dashboard = dynamic(loadToday);
const StudentHome = dynamic(loadHome, {
  loading: () => <HomeSkeleton />,
});

export default function DashboardPage() {
  const { user } = useAuthSession();
  const queryClient = useQueryClient();
  // `organization:list` is granted to SUPER_ADMIN alone.
  const isSuperAdmin = useCan("organization", "list");
  const look = useLook();

  if (!user) return null;
  if (isSuperAdmin) return <Navigate to="/super-admin" />;

  return (
    <PullToRefresh onRefresh={() => queryClient.invalidateQueries()}>
      {look === "new" && user.role === "STUDENT" ? (
        <StudentHome user={user} />
      ) : (
        <Dashboard name={user.name} currentUser={user} />
      )}
    </PullToRefresh>
  );
}
