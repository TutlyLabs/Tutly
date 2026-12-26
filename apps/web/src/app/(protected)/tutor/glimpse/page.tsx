"use client";

import { runsCourses } from "@tutly/auth/roles";
import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import PageLoader from "@/components/loader/PageLoader";
import { useLook } from "@/lib/use-look";
import GlimpseClient from "./_components/GlimpseClient";

/** In the new look the reports have the message to mentors. */
export default function GlimpsePage() {
  return useLook() === "new" ? (
    <Navigate to="/tutor/report" />
  ) : (
    <TodayGlimpsePage />
  );
}

function TodayGlimpsePage() {
  const { user, isPending } = useAuthSession();
  if (isPending) return <PageLoader />;
  if (!user) return <Navigate to="/sign-in" />;
  if (
    !runsCourses(user.role) &&
    user.role !== "SUPER_ADMIN" &&
    user.role !== "MENTOR"
  ) {
    return <Navigate to="/dashboard" />;
  }
  return <GlimpseClient />;
}
