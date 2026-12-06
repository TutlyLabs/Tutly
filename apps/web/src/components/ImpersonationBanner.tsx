"use client";

import { Eye, LogOut } from "lucide-react";
import { Button } from "@tutly/ui/button";
import { authClient } from "@/server/auth/client";
import { toast } from "sonner";
import type { SessionUser } from "@/lib/auth";

interface ImpersonationBannerProps {
  user: SessionUser;
  onStopImpersonating?: () => void;
}

export function ImpersonationBanner({
  user,
  onStopImpersonating,
}: ImpersonationBannerProps) {
  const handleStopImpersonating = async () => {
    try {
      await authClient.admin.stopImpersonating();
      toast.success("Successfully stopped impersonation");
      if (onStopImpersonating) {
        onStopImpersonating();
      } else {
        window.location.reload();
      }
    } catch (error: any) {
      toast.error(error.message || "Failed to stop impersonation");
    }
  };

  return (
    <div
      role="status"
      className="bg-warning text-warning-foreground py-1.5 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))]"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2 text-xs">
          <Eye className="size-4 shrink-0" />
          <span className="shrink-0">Viewing as</span>
          <span className="truncate font-semibold">
            {user.name || user.email}
          </span>
          {user.username && (
            <span className="hidden truncate sm:inline">@{user.username}</span>
          )}
          <span className="border-warning-foreground/40 shrink-0 rounded border px-1.5 py-0.5 leading-none font-medium">
            {user.role}
          </span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleStopImpersonating}
          className="bg-warning-foreground/15 text-warning-foreground hover:bg-warning-foreground/25 hover:text-warning-foreground dark:hover:bg-warning-foreground/25 h-7 shrink-0 px-2.5 text-xs"
        >
          <LogOut className="size-3.5" />
          Exit
        </Button>
      </div>
    </div>
  );
}
