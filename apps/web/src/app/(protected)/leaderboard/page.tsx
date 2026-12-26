"use client";

import dynamic from "next/dynamic";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import PageLoader from "@/components/loader/PageLoader";
import { League, LeagueSkeleton } from "@/components/league/League";
import { GroupMarks } from "@/components/league/MarksRanking";
import { useFeatures } from "@/lib/use-feature";
import { useLook } from "@/lib/use-look";
import { api } from "@/trpc/react";

const Leaderboard = dynamic(() => import("./_components/leaderboard"));

export default function LeaderboardPage() {
  const { user } = useAuthSession();
  const look = useLook();
  if (!user) return <PageLoader />;
  return look === "new" ? (
    <NewLook username={user.username} />
  ) : (
    <TodaysLook username={user.username} />
  );
}

function NewLook({ username }: { username: string }) {
  const { isPending, has } = useFeatures();
  if (isPending) return <LeagueSkeleton />;
  return has("engagement.league") ? (
    <League />
  ) : (
    <GroupMarks username={username} />
  );
}

function TodaysLook({ username }: { username: string }) {
  const { data, isLoading } = api.leaderboard.getFilters.useQuery();
  if (isLoading) return <PageLoader />;
  if (!data) return <div>Failed to load leaderboard data.</div>;
  return <Leaderboard currentUser={{ username }} courses={data.courses} />;
}
