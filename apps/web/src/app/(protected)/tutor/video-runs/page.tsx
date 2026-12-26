"use client";

import dynamic from "next/dynamic";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import PageLoader from "@/components/loader/PageLoader";
import { useLook } from "@/lib/use-look";

import { UploadedVideos } from "./_components/UploadedVideos";

const TodayVideoRuns = dynamic(() => import("./_components/TodayVideoRuns"));

const STAFF = ["INSTRUCTOR", "ADMIN", "SUPER_ADMIN"];

export default function VideoRunsPage() {
  const { user, isPending } = useAuthSession();
  const look = useLook();
  if (look !== "new") return <TodayVideoRuns />;
  if (isPending) return <PageLoader />;
  if (!user || !STAFF.includes(user.role)) return <Navigate to="/dashboard" />;
  return <UploadedVideos />;
}
