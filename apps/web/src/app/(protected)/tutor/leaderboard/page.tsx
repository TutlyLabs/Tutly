"use client";

import { useSearchParams } from "next/navigation";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import PageLoader from "@/components/loader/PageLoader";
import { api } from "@/trpc/react";
import Leaderboard from "./_components/leaderBoard";

export default function TutorLeaderboardPage() {
  const { user } = useAuthSession();
  const course = useSearchParams().get("course") ?? undefined;

  const q = api.leaderboard.getFilters.useQuery();
  if (!user || q.isLoading) return <PageLoader />;
  if (!q.data) {
    return <div>Failed to load leaderboard data.</div>;
  }
  return (
    <Leaderboard
      key={course}
      courses={q.data.courses}
      currentUser={user}
      mentors={q.data.mentors}
      selectedCourse={course}
    />
  );
}
