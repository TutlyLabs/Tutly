"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import { StaffLeague } from "@/components/league/StaffLeague";
import PageLoader from "@/components/loader/PageLoader";
import type { SessionUser } from "@/lib/auth";
import { useLeague } from "@/lib/use-feature";
import { useLook } from "@/lib/use-look";
import { api } from "@/trpc/react";
import Leaderboard from "./_components/leaderBoard";

export default function TutorLeaderboardPage() {
  const { user } = useAuthSession();
  const look = useLook();
  if (!user) return <PageLoader />;
  return look === "new" ? <NewLook user={user} /> : <TodaysLook />;
}

/** Without a League, staff compare in Reports. Its switch stays here. */
function NewLook({ user }: { user: SessionUser }) {
  const { isPending, hasPage } = useLeague(user);
  if (isPending) return <PageLoader />;
  return hasPage ? (
    <StaffLeague user={user} />
  ) : (
    <Navigate to="/tutor/report" />
  );
}

function TodaysLook() {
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
