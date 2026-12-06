"use client";

import { TriangleAlert } from "lucide-react";

import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";
import { RankListSkeleton } from "./_components/RankList";
import { api } from "@/trpc/react";
import Leaderboard from "./_components/leaderboard";

export default function LeaderboardPage() {
  const q = api.leaderboard.getLeaderboardData.useQuery();
  if (q.isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Leaderboard" />
        <RankListSkeleton />
      </div>
    );
  }
  if (!q.data) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Leaderboard" />
        <Card>
          <EmptyState
            icon={<TriangleAlert />}
            title="Could not load the leaderboard"
            description="Refresh the page to try again."
          />
        </Card>
      </div>
    );
  }
  const { currentUser, submissions, courses } = q.data;
  return (
    <Leaderboard
      currentUser={currentUser}
      submissions={submissions}
      courses={courses}
    />
  );
}
