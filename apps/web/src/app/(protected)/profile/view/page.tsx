"use client";

import { useSearchParams } from "next/navigation";

import { Navigate } from "@/components/auth/Navigate";
import { ProfileViewClient } from "@/components/profile/ProfileViewClient";
import { isCapacitorBuild } from "@/lib/native";

export default function ProfileViewPage() {
  const username = useSearchParams().get("u") ?? "";
  if (!username) return <Navigate to="/profile" />;
  if (!isCapacitorBuild) return <Navigate to={`/u/${username}`} />;
  return <ProfileViewClient username={username} />;
}
