"use client";

import { Suspense } from "react";

import "@/styles/globals.css";
import { AppShell, AppShellLoading } from "@/components/shell";
import { LayoutProvider } from "@/providers/layout-provider";
import Crisp from "@/components/Crisp";
import { FullPageSpinnerSkeleton } from "@/components/loader/Skeletons";
import { ProtectedShell } from "@/components/auth/ProtectedShell";
import { UploadGuard } from "@/lib/video-upload/use-uploads";
import { authClient } from "@/server/auth/client";
import { api } from "@/trpc/react";
import { moduleEnabled } from "@tutly/auth/modules";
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

  if (!data?.user) return <AppShellLoading />;
  const user = data.user;
  const isImpersonating = (data.session as { impersonatedBy?: string } | null)
    ?.impersonatedBy;

  return (
    <LayoutProvider>
      <NotificationsProvider>
        <AppShell
          user={user}
          impersonating={Boolean(isImpersonating)}
          integrations={integrationsQ.data ?? false}
          assistant={
            Boolean(aiAssistantQ.data) &&
            moduleEnabled(user.organization, "assistant")
          }
        >
          <Suspense fallback={<FullPageSpinnerSkeleton />}>{children}</Suspense>
        </AppShell>
        <Crisp user={user} organization={user.organization} />
        <UploadGuard />
      </NotificationsProvider>
    </LayoutProvider>
  );
}
