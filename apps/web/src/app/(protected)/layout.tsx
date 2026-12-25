"use client";

import { Suspense } from "react";

import "@/styles/globals.css";
import { ImpersonationBanner } from "@/components/ImpersonationBanner";
import { LayoutProvider } from "@/providers/layout-provider";
import Crisp from "@/components/Crisp";
import { AppShellSkeleton, PageSkeleton } from "@/components/loader/Skeletons";
import { ProtectedShell } from "@/components/auth/ProtectedShell";
import { AppShell } from "@/components/shell/AppShell";
import { authClient } from "@/server/auth/client";
import { api } from "@/trpc/react";
import { NotificationsProvider } from "@/providers/notifications-provider";

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ProtectedShell>
      <ProtectedLayoutContent>{children}</ProtectedLayoutContent>
    </ProtectedShell>
  );
}

function ProtectedLayoutContent({ children }: { children: React.ReactNode }) {
  const { data } = authClient.useSession();
  const integrationsQ = api.featureFlags.isEnabled.useQuery({
    key: "integrations_tab",
  });
  const aiAssistantQ = api.featureFlags.isEnabled.useQuery({
    key: "ai_assistant",
  });

  if (!data?.user) return <AppShellSkeleton />;
  const user = data.user;
  const isImpersonating = (data.session as { impersonatedBy?: string } | null)
    ?.impersonatedBy;

  return (
    <LayoutProvider>
      <NotificationsProvider>
        <AppShell
          user={user}
          flags={{
            integrations: integrationsQ.data ?? false,
            assistant: aiAssistantQ.data ?? false,
          }}
          banner={isImpersonating && <ImpersonationBanner user={user} />}
        >
          <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
        </AppShell>
        <Crisp user={user} organization={user.organization} />
      </NotificationsProvider>
    </LayoutProvider>
  );
}
