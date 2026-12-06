"use client";

import Link from "next/link";
import Image from "next/image";
import { useIsMobile } from "@tutly/hooks";
import type { SessionUser } from "@/lib/auth";
import { useLayout } from "@/providers/layout-provider";
import { useState, useEffect } from "react";

import { ModeToggle } from "../ModeToggle";
import { DynamicBreadcrumbs } from "./DynamicBreadcrumbs";
import { UserMenu } from "./UserMenu";
import Notifications from "../Notifications";
import { CommandPalette, CommandPaletteTrigger } from "../CommandPalette";
import { usePathname } from "next/navigation";
import { LifeBuoy } from "lucide-react";
import { Button } from "@tutly/ui/button";
import { openCrispChat } from "../Crisp";

interface AppHeaderProps {
  user: SessionUser;
  crumbReplacement?: Record<string, string>;
}

export function AppHeader({ user, crumbReplacement = {} }: AppHeaderProps) {
  const isMobile = useIsMobile();
  const pathname = usePathname();
  const { hideHeader } = useLayout();
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
      }
    };

    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  if (hideHeader) {
    return null;
  }

  return (
    <>
      <header
        className={[
          "bg-background sticky top-0 z-40 flex shrink-0 items-center border-b",
          "h-[calc(3.5rem+env(safe-area-inset-top))]",
          "pt-[env(safe-area-inset-top)]",
          "pr-[max(0.75rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))]",
          "sm:pr-[max(1.25rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))]",
        ].join(" ")}
      >
        <div className="flex w-full items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center">
            {isMobile ? (
              <Link
                href="/dashboard"
                aria-label="Tutly home"
                className="flex items-center gap-2 select-none"
              >
                <Image
                  src="/icon.png"
                  alt=""
                  width={28}
                  height={28}
                  className="size-7 rounded-md object-contain"
                  priority
                />
                <span className="text-foreground truncate text-[15px] font-semibold tracking-tight">
                  {user.organization?.name ?? "Tutly"}
                </span>
              </Link>
            ) : (
              <DynamicBreadcrumbs
                pathname={pathname}
                crumbReplacement={crumbReplacement}
              />
            )}
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            {!isMobile && (
              <CommandPaletteTrigger
                onClick={() => setCommandPaletteOpen(true)}
                className="mr-1 w-[240px]"
              />
            )}
            {!isMobile && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Help and support"
                title="Help and support"
                onClick={() => openCrispChat()}
                className="text-muted-foreground hover:text-foreground size-9"
              >
                <LifeBuoy className="size-[18px]" />
              </Button>
            )}
            <ModeToggle />
            <Notifications user={user} />
            <UserMenu user={user} />
          </div>
        </div>
      </header>
      <CommandPalette
        user={user}
        open={commandPaletteOpen}
        onOpenChange={setCommandPaletteOpen}
      />
    </>
  );
}
