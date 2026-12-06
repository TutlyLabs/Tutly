"use client";

import "@/styles/globals.css";
import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import { AuthShell } from "./_components/AuthShell";
import { FeatureFlagsProvider } from "./_components/FeatureFlagsProvider";
import { api } from "@/trpc/react";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isPending } = useAuthSession();
  const googleQ = api.featureFlags.isEnabled.useQuery({
    key: "google_sign_in",
  });
  const githubQ = api.featureFlags.isEnabled.useQuery({
    key: "github_sign_in",
  });

  const isOAuthLogin =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).has("sig");
  if (!isPending && user && !isOAuthLogin) return <Navigate to="/dashboard" />;

  return (
    <FeatureFlagsProvider
      isGoogleSignInEnabled={googleQ.data ?? false}
      isGithubSignInEnabled={githubQ.data ?? false}
    >
      <AuthShell>{children}</AuthShell>
    </FeatureFlagsProvider>
  );
}
