"use client";

import dynamic from "next/dynamic";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import PageLoader from "@/components/loader/PageLoader";
import { League, LeagueSkeleton } from "@/components/league/League";
import { useFeatures } from "@/lib/use-feature";
import { useLook } from "@/lib/use-look";
import { api } from "@/trpc/react";

const Leaderboard = dynamic(() => import("./_components/leaderboard"));

export default function LeaderboardPage() {
  const { user } = useAuthSession();
  const look = useLook();
  if (!user) return <PageLoader />;
  return look === "new" ? <NewLook /> : <TodaysLook username={user.username} />;
}

/** Without a league there is no ranking, and nobody reads the marks of others. */
function NewLook() {
  const { isPending, has } = useFeatures();
  if (isPending) return <LeagueSkeleton />;
  return has("engagement.league") ? <League /> : <Navigate to="/dashboard" />;
}

function TodaysLook({ username }: { username: string }) {
  const { data, isLoading } = api.leaderboard.getFilters.useQuery();
  if (isLoading) return <PageLoader />;
  if (!data) return <div>Failed to load leaderboard data.</div>;
  return <Leaderboard currentUser={{ username }} courses={data.courses} />;
}
