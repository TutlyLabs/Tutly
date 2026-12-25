"use client";

import { ImpersonationBanner } from "@/components/ImpersonationBanner";
import { LayoutContent } from "@/components/LayoutContent";
import type { ShellProps } from "@/components/shell/Shell";

import { AppHeader } from "./AppHeader";
import { AppSidebar } from "./AppSidebar";

export function TodayShell({
  user,
  impersonating,
  integrations,
  assistant,
  children,
}: ShellProps) {
  return (
    <div className="flex h-screen w-full overflow-hidden">
      <div>
        <AppSidebar
          user={user}
          isIntegrationsEnabled={integrations}
          isAIAssistantEnabled={assistant}
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col transition-all duration-300 ease-in-out">
        {impersonating && <ImpersonationBanner user={user} />}
        <AppHeader user={user} />
        <LayoutContent>{children}</LayoutContent>
      </div>
    </div>
  );
}
