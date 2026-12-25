"use client";

import "@/styles/globals.css";
import { AppShell } from "@/components/shell/AppShell";
import { LayoutProvider } from "@/providers/layout-provider";
import { Navigate } from "@/components/auth/Navigate";
import {
  ProtectedShell,
  useAuthSession,
} from "@/components/auth/ProtectedShell";
import { useCan } from "@/lib/permissions/client";

export default function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ProtectedShell>
      <SuperAdminContent>{children}</SuperAdminContent>
    </ProtectedShell>
  );
}

function SuperAdminContent({ children }: { children: React.ReactNode }) {
  const { user } = useAuthSession();
  // `organization:list` is granted to SUPER_ADMIN alone.
  const isSuperAdmin = useCan("organization", "list");

  if (!user) return null;
  if (!isSuperAdmin) return <Navigate to="/dashboard" />;

  return (
    <LayoutProvider>
      <AppShell user={user}>{children}</AppShell>
    </LayoutProvider>
  );
}
