"use client";

import PageLoader from "@/components/loader/PageLoader";
import { useHeading } from "@/components/shell/heading";
import { api } from "@/trpc/react";

import ProfilePage from "../_components/ProfilePage";

/** Everything about the account that is not on the public page. */
export default function DetailsPage() {
  useHeading("Private details", "/profile");
  const query = api.users.getUserProfile.useQuery();
  if (query.isLoading) return <PageLoader />;
  return <ProfilePage userProfile={query.data} />;
}
