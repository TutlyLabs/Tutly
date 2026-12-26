"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { LoadedPortfolio } from "@/components/portfolio/PublicProfile";
import { ProfileViewClient } from "@/components/profile/ProfileViewClient";
import { isCapacitorBuild } from "@/lib/native";
import { useLook } from "@/lib/use-look";

export default function ProfileViewPage() {
  const username = useSearchParams().get("u") ?? "";
  const isNew = useLook() === "new";
  if (!username) return <Navigate to="/profile" />;
  if (!isCapacitorBuild) return <Navigate to={`/u/${username}`} />;
  return isNew ? (
    <LoadedPortfolio address={username} />
  ) : (
    <ProfileViewClient username={username} />
  );
}
