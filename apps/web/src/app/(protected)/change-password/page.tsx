"use client";

import { KeyRound } from "lucide-react";

import { EmptyState } from "@tutly/ui/empty-state";
import PageLoader from "@/components/loader/PageLoader";
import { api } from "@/trpc/react";
import ChangePassword from "@/app/(protected)/profile/_components/ChangePassword";

export default function ChangePasswordPage() {
  const q = api.users.checkUserPassword.useQuery();
  if (q.isLoading) return <PageLoader />;
  if (!q.data) {
    return (
      <EmptyState
        icon={<KeyRound />}
        title="Could not load your account"
        description="Refresh the page to try again."
      />
    );
  }
  const { isPasswordExists, email } = q.data;
  return (
    <ChangePassword isPasswordExists={isPasswordExists} email={email ?? ""} />
  );
}
