"use client";

import { authClient } from "@/server/auth/client";
import { AppShellLoading } from "@/components/shell";
import { Navigate } from "./Navigate";

export function ProtectedShell({ children }: { children: React.ReactNode }) {
  const { data, isPending } = authClient.useSession();

  if (isPending) return <AppShellLoading />;
  if (!data?.user) return <Navigate to="/sign-in" />;
  return <>{children}</>;
}

export function useAuthSession() {
  const { data, isPending } = authClient.useSession();
  return {
    user: data?.user ?? null,
    session: data?.session ?? null,
    isPending,
  };
}
