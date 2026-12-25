"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { useIsMobile } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import { cn } from "@tutly/utils";

import { CommandPalette } from "@/components/CommandPalette";
import Notifications from "@/components/Notifications";
import { UserAvatar } from "@/components/UserAvatar";
import {
  activeUrl,
  getNavigation,
  getTabs,
  type NavFlags,
} from "@/config/navigation";
import type { SessionUser } from "@/lib/auth";
import { haptics } from "@/lib/haptics";
import { useLayout } from "@/providers/layout-provider";
import { api } from "@/trpc/react";

import { AccountMenu } from "./AccountMenu";
import { MoreSheet } from "./MoreSheet";
import { NavPanel, OrgMark } from "./NavPanel";
import { PageFrame } from "./PageFrame";
import { SidePanelSlot } from "./side-panel-slot";
import { TabBar } from "./TabBar";

const STORAGE_KEY = "sidebarOpen";

const ROLE_LABEL: Record<SessionUser["role"], string> = {
  STUDENT: "Student",
  MENTOR: "Mentor",
  INSTRUCTOR: "Instructor",
  ADMIN: "Administrator",
  SUPER_ADMIN: "Tutly admin",
};

export function AppShell({
  user,
  flags,
  banner,
  children,
}: {
  user: SessionUser;
  flags?: NavFlags;
  banner?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const isMobile = useIsMobile();
  const { forceClose, hideHeader, hideSidebar } = useLayout();
  const [open, setOpen] = useState(true);
  const [openHere, setOpenHere] = useState(false);
  const [searching, setSearching] = useState(false);
  const [more, setMore] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  const { assistant = false, integrations = false } = flags ?? {};
  const groups = useMemo(
    () => getNavigation(user.role, { assistant, integrations }),
    [user.role, assistant, integrations],
  );
  const tabs = useMemo(() => getTabs(groups), [groups]);
  const active = activeUrl(groups, pathname);
  const activeLink = groups
    .flatMap((group) => group.links)
    .find((link) => link.url === active);
  const isConsole = user.role === "SUPER_ADMIN";

  const unread = api.chat.getUnreadCount.useQuery(undefined, {
    refetchInterval: 30_000,
    enabled: !isConsole,
  });
  const badges = { "/community": unread.data?.count ?? 0 };

  const org = {
    name: isConsole ? "Tutly" : (user.organization?.name ?? "Tutly"),
    logo: user.organization?.logo ?? "/logo-192x192.png",
  };

  useEffect(() => {
    setOpen(localStorage.getItem(STORAGE_KEY) !== "false");
  }, []);
  useEffect(() => setOpenHere(false), [pathname]);

  const collapsed = forceClose ? !openHere : !open;
  const toggle = useCallback(() => {
    if (forceClose) {
      setOpenHere((value) => !value);
      return;
    }
    setOpen((value) => {
      localStorage.setItem(STORAGE_KEY, String(!value));
      return !value;
    });
  }, [forceClose]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      if (event.key === "k") {
        event.preventDefault();
        setSearching((value) => !value);
      }
      if (event.key === "\\") {
        event.preventDefault();
        toggle();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [toggle]);

  return (
    <div className="bg-frame flex h-dvh w-full flex-col overflow-hidden">
      <a
        href="#main-content"
        className="bg-primary text-primary-foreground sr-only z-[100] rounded-lg px-3 py-2 text-sm font-medium focus:not-sr-only focus:absolute focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      {banner}
      <div className="flex min-h-0 flex-1">
        {!isMobile && !hideSidebar && (
          <div className="hidden md:block">
            <NavPanel
              org={org}
              groups={groups}
              pathname={pathname}
              badges={badges}
              collapsed={collapsed}
              onToggle={toggle}
              onSearch={() => setSearching(true)}
              updates={!isConsole && <Notifications user={user} />}
              account={
                <AccountMenu user={user} side="top">
                  <button
                    type="button"
                    aria-label="Your account"
                    className="hover:bg-sidebar-accent focus-visible:ring-sidebar-ring flex min-w-0 cursor-pointer items-center gap-2.5 rounded-lg p-1.5 text-left outline-none focus-visible:ring-2 data-[wide=true]:flex-1"
                    data-wide={!collapsed}
                  >
                    <UserAvatar src={user.image} name={user.name} size={32} />
                    {!collapsed && (
                      <span className="min-w-0">
                        <span className="block truncate text-sm leading-5 font-medium">
                          {user.name}
                        </span>
                        <span className="text-muted-foreground block text-xs leading-4">
                          {ROLE_LABEL[user.role]}
                        </span>
                      </span>
                    )}
                  </button>
                </AccountMenu>
              }
            />
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          {isMobile && !hideHeader && (
            <header className="bg-background flex shrink-0 items-center gap-1 border-b pt-[env(safe-area-inset-top)] pr-[max(0.75rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))]">
              <Link
                href="/dashboard"
                aria-label={`${org.name}, home`}
                className="focus-visible:ring-ring flex h-14 min-w-0 items-center gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-inset"
              >
                <OrgMark src={org.logo} name={org.name} size="sm" />
                <span className="truncate text-[15px] font-semibold">
                  {activeLink?.title ?? org.name}
                </span>
              </Link>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Search"
                className="ml-auto"
                onClick={() => setSearching(true)}
              >
                <Search className="size-5" />
              </Button>
              {!isConsole && <Notifications user={user} />}
              <AccountMenu user={user} side="bottom">
                <button
                  type="button"
                  aria-label="Your account"
                  className="focus-visible:ring-ring ml-1 cursor-pointer rounded-full outline-none focus-visible:ring-2"
                >
                  <UserAvatar src={user.image} name={user.name} size={30} />
                </button>
              </AccountMenu>
            </header>
          )}

          <div
            className={cn(
              "flex min-h-0 flex-1",
              !hideSidebar && "md:py-2 md:pr-2",
            )}
          >
            <SidePanelSlot value={slot}>
              <Suspense fallback={null}>
                <PageFrame>{children}</PageFrame>
              </Suspense>
            </SidePanelSlot>
            <aside
              ref={setSlot}
              aria-label="At a glance"
              className="hidden w-[316px] shrink-0 scrollbar-none space-y-2 overflow-auto pl-2 empty:hidden xl:block"
            />
          </div>

          {isMobile && !hideSidebar && (
            <TabBar
              tabs={tabs}
              active={active}
              badges={badges}
              moreActive={!tabs.some((tab) => tab.url === active)}
              onNavigate={() => void haptics.light()}
              onMore={() => {
                void haptics.light();
                setMore(true);
              }}
            />
          )}
        </div>
      </div>

      <MoreSheet
        open={more}
        onOpenChange={setMore}
        groups={groups}
        active={active}
      />
      <CommandPalette
        user={user}
        open={searching}
        onOpenChange={setSearching}
      />
    </div>
  );
}
