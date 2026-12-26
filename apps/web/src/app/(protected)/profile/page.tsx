"use client";

import dynamic from "next/dynamic";

import PageLoader from "@/components/loader/PageLoader";
import { useLook } from "@/lib/use-look";
import { api } from "@/trpc/react";

import ProfilePage from "./_components/ProfilePage";

const OwnPage = dynamic(() => import("@/components/portfolio/own/OwnPage"), {
  loading: () => <PageLoader />,
});

export default function Profile() {
  return useLook() === "new" ? <OwnPage /> : <TodayProfile />;
}

function TodayProfile() {
  const q = api.users.getUserProfile.useQuery();
  if (q.isLoading) return <PageLoader />;
  return <ProfilePage userProfile={q.data} />;
}
