"use client";

import { useSearchParams } from "next/navigation";

import { TriangleAlert } from "lucide-react";

import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";
import { RankListSkeleton } from "@/app/(protected)/leaderboard/_components/RankList";
import { api } from "@/trpc/react";
import Leaderboard from "./_components/leaderBoard";

export default function TutorLeaderboardPage() {
  const sp = useSearchParams();
  const course = sp.get("course") ?? undefined;
  const mentor = sp.get("mentor") ?? undefined;

  const q = api.leaderboard.getTutorLeaderboardData.useQuery({
    course,
    mentor,
  });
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
  const {
    submissions,
    courses,
    currentUser,
    mentors,
    selectedCourse,
    selectedMentor,
  } = q.data;
  return (
    <Leaderboard
      submissions={submissions}
      courses={courses}
      currentUser={currentUser}
      mentors={mentors}
      selectedCourse={selectedCourse}
      selectedMentor={selectedMentor}
    />
  );
}
