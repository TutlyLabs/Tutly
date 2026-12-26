"use client";

import { useEffect } from "react";

import { recallSession, rememberSession } from "@/lib/auth/offline-session";
import { mustReplacePassword } from "@tutly/auth/session";

import { authClient } from "@/server/auth/client";
import { AppShellLoading } from "@/components/shell";
import { FirstPassword } from "./FirstPassword";
import { Navigate } from "./Navigate";

export function ProtectedShell({ children }: { children: React.ReactNode }) {
  const state = authClient.useSession();
  const { data, error, isPending } = state;
  // Decided while rendering: without a connection the check fails at once, and
  // the way to the sign-in page would be faster than an effect.
  const known = recallSession(state);

  useEffect(() => {
    rememberSession({ data, error, isPending });
    if (!known) return;
    // Everything that asks for the session gets the same answer.
    const { session } = authClient.$store.atoms;
    session?.set({ ...session.get(), data: known });
    // `known` is a new object each time; what it depends on is listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, error, isPending]);

  if (isPending || known) return <AppShellLoading />;
  if (!data?.user) return <Navigate to="/sign-in" />;
  // The server refuses every other call until then.
  if (mustReplacePassword(data.user)) {
    const { impersonatedBy } = data.session as { impersonatedBy?: string };
    return (
      <FirstPassword
        user={data.user}
        isImpersonated={Boolean(impersonatedBy)}
      />
    );
  }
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
