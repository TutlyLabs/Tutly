"use client";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import PageLoader from "@/components/loader/PageLoader";
import { api } from "@/trpc/react";
import Leaderboard from "./_components/leaderboard";

export default function LeaderboardPage() {
  const { user } = useAuthSession();
  const q = api.leaderboard.getFilters.useQuery();
  if (!user || q.isLoading) return <PageLoader />;
  if (!q.data) {
    return <div>Failed to load leaderboard data.</div>;
  }
  return <Leaderboard currentUser={user} courses={q.data.courses} />;
}
