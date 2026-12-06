"use client";

import { ChevronRight, Menu } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { haptics } from "@/lib/haptics";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@tutly/ui/collapsible";
import { SidebarProvider, SidebarTrigger, useSidebar } from "@tutly/ui/sidebar";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@tutly/ui/sidebar";
import { getDefaultSidebarItems } from "@/config/sidebar";
import { useIsMobile } from "@tutly/hooks";
import type { SessionUser } from "@/lib/auth";
import { cn } from "@tutly/utils";
import { usePathname } from "next/navigation";
import { useLayout } from "@/providers/layout-provider";
import { api } from "@/trpc/react";
import { useNotifications } from "@/providers/notifications-provider";

export interface SidebarItem {
  title: string;
  url: string;
  icon: React.ElementType;
  items?: SidebarItem[];
  isActive?: boolean;
  className?: string;
  badge?: number;
}

interface AppSidebarProps {
  user: SessionUser;
  className?: string;
  isIntegrationsEnabled?: boolean | undefined;
  isAIAssistantEnabled?: boolean | undefined;
}

function OrgLogo({ src, name }: { src: string; name: string }) {
  const [error, setError] = useState(false);
  const initial = name.charAt(0).toUpperCase();
  return (
    <div className="bg-sidebar-primary text-sidebar-primary-foreground ring-sidebar-border flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-md ring-1">
      {!error ? (
        <img
          src={src}
          alt=""
          className="size-7 object-cover"
          onError={() => setError(true)}
        />
      ) : (
        <span className="text-xs font-semibold">{initial}</span>
      )}
    </div>
  );
}

const ROLE_LABELS: Record<string, string> = {
  STUDENT: "Student",
  MENTOR: "Mentor",
  INSTRUCTOR: "Instructor",
  ADMIN: "Admin",
  SUPER_ADMIN: "Super admin",
};

export const formatRole = (role: string) => ROLE_LABELS[role] ?? role;

const navRow =
  "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground relative flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-sm font-medium transition-colors max-md:h-11 max-md:text-[15px] [&>svg]:size-4";
const navRowActive =
  "bg-sidebar-accent text-sidebar-accent-foreground before:bg-primary before:absolute before:top-2 before:bottom-2 before:left-0 before:w-0.5 before:rounded-full [&_svg:first-child]:text-primary";

const MOBILE_TAB_PRIORITY = [
  "/dashboard",
  "/super-admin",
  "/courses",
  "/assignments",
  "/tutor/assignments",
  "/community",
  "/super-admin/organizations",
  "/super-admin/users",
  "/schedule",
];
const MOBILE_TAB_LABELS: Record<string, string> = {
  "/dashboard": "Home",
  "/super-admin": "Home",
};

function MoreTab({ active }: { active: boolean }) {
  const { setOpenMobile } = useSidebar();
  return (
    <button
      type="button"
      aria-label="Open menu"
      onClick={() => {
        void haptics.light();
        setOpenMobile(true);
      }}
      className={cn(
        "flex w-full flex-col items-center justify-center gap-1 pt-2 pb-1.5 text-[11px] leading-none font-medium",
        active ? "text-primary" : "text-muted-foreground",
      )}
    >
      <span
        className={cn(
          "grid h-7 w-12 place-items-center rounded-full transition-colors",
          active && "bg-primary/10",
        )}
      >
        <Menu className="size-5" />
      </span>
      More
    </button>
  );
}

export function AppSidebar({
  user,
  className,
  isIntegrationsEnabled,
  isAIAssistantEnabled,
}: AppSidebarProps) {
  const { forceClose, hideSidebar } = useLayout();
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(() => !forceClose);
  const isMobile = useIsMobile();
  const { setOpen: openNotifications } = useNotifications();

  const rawSidebarItems = useMemo(
    () =>
      getDefaultSidebarItems({
        role: user.role,
        isAdmin: user.isAdmin,
        isIntegrationsEnabled: isIntegrationsEnabled ?? false,
        isAIAssistantEnabled: isAIAssistantEnabled ?? false,
      }),
    [user.role, user.isAdmin, isIntegrationsEnabled, isAIAssistantEnabled],
  );

  const { data: unreadData } = api.chat.getUnreadCount.useQuery(undefined, {
    refetchInterval: 30_000,
  });
  const unreadCount = unreadData?.count ?? 0;

  const { data: notifications = [] } =
    api.notifications.getNotifications.useQuery(undefined, {
      refetchInterval: 60_000,
    });
  const unreadNotifCount = notifications.filter((n: any) => !n.readAt).length;

  const sidebarItems = useMemo(
    () =>
      rawSidebarItems
        .filter((item) => {
          if (item.url === "/downloads" && !isMobile) return false;
          return true;
        })
        .map((item) => {
          if (item.url === "/community" && unreadCount > 0)
            return { ...item, badge: unreadCount };
          if (item.url === "/notifications" && unreadNotifCount > 0)
            return { ...item, badge: unreadNotifCount };
          return item;
        }),
    [rawSidebarItems, unreadCount, unreadNotifCount, isMobile],
  );

  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("sidebarOpen");
      if (saved !== null) {
        setIsOpen(forceClose ? false : saved === "true");
      }
    }
  }, [forceClose]);

  const organizationName =
    user.role === "SUPER_ADMIN"
      ? "Tutly Admin"
      : user.organization?.name || "Tutly";
  const organizationLogo = user.organization?.logo || "/logo-with-bg.png";

  const handleOpenChange = (open: boolean) => {
    // On desktop, forceClose pages can't toggle sidebar open.
    // On mobile, the hamburger should always work, even on forceClose pages.
    if (forceClose && !isMobile) return;
    setIsOpen(open);
    if (!isMobile) {
      localStorage.setItem("sidebarOpen", String(open));
    }
  };

  // Mobile sheet always renders expanded; desktop respects collapse state.
  const expanded = isMobile ? true : isOpen;
  const headerCollapsed = isMobile ? false : forceClose;

  const mobileTabs = useMemo(() => {
    if (!pathname) return { tabs: [], moreActive: false };
    const isActive = (url: string) =>
      pathname === url || pathname.startsWith(url + "/");

    const leaves = sidebarItems.flatMap((item) =>
      item.items?.length
        ? item.items.map((sub) => ({ ...sub, icon: item.icon }))
        : [item],
    );
    const picked = MOBILE_TAB_PRIORITY.flatMap((url) => {
      const match = leaves.find((leaf) => leaf.url === url);
      return match ? [match] : [];
    }).slice(0, 4);

    const activeUrl = picked
      .filter((tab) => isActive(tab.url))
      .sort((a, b) => b.url.length - a.url.length)[0]?.url;

    return {
      tabs: picked.map((tab) => ({
        title: MOBILE_TAB_LABELS[tab.url] ?? tab.title,
        url: tab.url,
        icon: tab.icon,
        active: tab.url === activeUrl,
        badge: tab.badge,
      })),
      moreActive: !activeUrl,
    };
  }, [sidebarItems, pathname]);

  if (hideSidebar) return null;

  const matchPath = (url: string | undefined) => {
    if (!url || url === "#") return false;
    return pathname === url || pathname.startsWith(url + "/");
  };

  return (
    <div
      className={cn(
        "flex-shrink-0 overflow-hidden transition-[width] duration-200 ease-out",
        {
          "md:w-[240px]": isOpen && !forceClose,
          "md:w-[50px]": !isOpen || forceClose,
        },
      )}
    >
      <SidebarProvider
        onOpenChange={handleOpenChange}
        open={isMobile ? isOpen : isOpen && !forceClose}
      >
        <Sidebar
          collapsible={isMobile ? "offcanvas" : "icon"}
          className={cn(
            "h-screen",
            isOpen && !forceClose ? "md:w-[240px]" : "md:w-[50px]",
            className,
          )}
        >
          <SidebarHeader
            className={cn(
              "h-14 justify-center p-2",
              isMobile && "mt-[env(safe-area-inset-top)]",
            )}
          >
            <div
              className={cn(
                "flex w-full items-center gap-1",
                expanded ? "justify-between" : "justify-center",
              )}
            >
              <Link
                href="/dashboard"
                aria-label="Go to dashboard"
                className="hover:bg-sidebar-accent flex min-w-0 items-center gap-2.5 rounded-md p-1.5 transition-colors"
              >
                <OrgLogo src={organizationLogo} name={organizationName} />
                {!headerCollapsed && expanded && (
                  <div className="grid min-w-0 flex-1 text-left leading-tight">
                    <span className="text-sidebar-accent-foreground truncate text-sm font-semibold">
                      {organizationName}
                    </span>
                    <span className="text-muted-foreground truncate text-xs">
                      {formatRole(user.role)}
                    </span>
                  </div>
                )}
              </Link>
              {!headerCollapsed && !isMobile && expanded && (
                <SidebarTrigger
                  aria-label="Collapse sidebar"
                  className="text-muted-foreground hover:text-foreground size-7 shrink-0"
                />
              )}
            </div>
          </SidebarHeader>
          {!headerCollapsed && !isMobile && !expanded && (
            <div className="flex justify-center pb-1">
              <SidebarTrigger
                aria-label="Expand sidebar"
                className="text-muted-foreground hover:text-foreground size-7"
              />
            </div>
          )}
          <SidebarContent>
            <SidebarGroup className="pt-1">
              <SidebarMenu className="gap-0.5">
                {sidebarItems.map((item) => {
                  const ItemIcon = item.icon;
                  const activeSubUrl: string | null = (() => {
                    if (!item.items) return null;
                    let best: string | null = null;
                    for (const sub of item.items) {
                      if (sub.url && matchPath(sub.url)) {
                        if (!best || sub.url.length > best.length)
                          best = sub.url;
                      }
                    }
                    return best;
                  })();
                  const isItemActive = matchPath(item.url);
                  const isSubItemActive = activeSubUrl !== null;
                  const badgeDot = !!item.badge && (
                    <span className="bg-destructive ring-sidebar absolute -top-0.5 -right-0.5 size-1.5 rounded-full ring-2" />
                  );
                  const badgeCount = !!item.badge && expanded && (
                    <span className="bg-primary/10 text-primary ml-auto rounded-full px-1.5 py-0.5 text-[11px] leading-none font-semibold tabular-nums">
                      {item.badge > 99 ? "99+" : item.badge}
                    </span>
                  );
                  return (
                    <Collapsible
                      key={item.title}
                      asChild
                      defaultOpen={item.isActive ?? isSubItemActive}
                      className={`group/collapsible ${item.className ?? ""}`}
                    >
                      <SidebarMenuItem>
                        {item.items ? (
                          <>
                            {expanded ? (
                              <CollapsibleTrigger asChild>
                                <SidebarMenuButton
                                  className={cn(
                                    navRow,
                                    isSubItemActive &&
                                      "text-sidebar-accent-foreground [&_svg:first-child]:text-primary",
                                  )}
                                >
                                  <ItemIcon />
                                  <span>{item.title}</span>
                                  <ChevronRight className="text-muted-foreground ml-auto !size-3.5 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                                </SidebarMenuButton>
                              </CollapsibleTrigger>
                            ) : (
                              <SidebarMenuButton
                                aria-label={item.title}
                                tooltip={{
                                  children: (
                                    <div className="flex w-[180px] flex-col py-1">
                                      <div className="text-muted-foreground px-3 pt-1 pb-1.5 text-[11px] font-medium">
                                        {item.title}
                                      </div>
                                      {item.items?.map((subItem) => (
                                        <Link
                                          key={subItem.title}
                                          href={subItem.url}
                                          className={cn(
                                            "relative mx-1 flex items-center rounded-sm px-2 py-1.5 text-sm transition-colors outline-none select-none",
                                            matchPath(subItem.url)
                                              ? "bg-accent text-accent-foreground font-medium"
                                              : "text-popover-foreground hover:bg-accent hover:text-accent-foreground",
                                            "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
                                          )}
                                        >
                                          <span className="truncate">
                                            {subItem.title}
                                          </span>
                                        </Link>
                                      ))}
                                    </div>
                                  ),
                                  className:
                                    "!bg-popover !text-popover-foreground border shadow-lg p-0",
                                  side: "right",
                                  sideOffset: 8,
                                  align: "start",
                                  hideArrow: true,
                                }}
                                className={cn(
                                  navRow,
                                  "justify-center",
                                  (isItemActive || isSubItemActive) &&
                                    "bg-sidebar-accent text-sidebar-accent-foreground [&_svg:first-child]:text-primary",
                                )}
                              >
                                <ItemIcon />
                              </SidebarMenuButton>
                            )}
                            {expanded && (
                              <CollapsibleContent>
                                <SidebarMenuSub className="mr-0 ml-[18px] gap-0.5 py-1 pr-0 pl-2">
                                  {item.items?.map((subItem) => (
                                    <SidebarMenuSubItem key={subItem.title}>
                                      <SidebarMenuSubButton
                                        asChild
                                        className={cn(
                                          "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground h-8 cursor-pointer rounded-md px-2.5 text-sm transition-colors max-md:h-10 max-md:text-[15px]",
                                          subItem.url === activeSubUrl &&
                                            "bg-sidebar-accent text-sidebar-accent-foreground font-medium",
                                          subItem.className ?? "",
                                        )}
                                      >
                                        <Link
                                          href={subItem.url}
                                          aria-current={
                                            subItem.url === activeSubUrl
                                              ? "page"
                                              : undefined
                                          }
                                        >
                                          <span>{subItem.title}</span>
                                        </Link>
                                      </SidebarMenuSubButton>
                                    </SidebarMenuSubItem>
                                  ))}
                                </SidebarMenuSub>
                              </CollapsibleContent>
                            )}
                          </>
                        ) : item.url === "/notifications" ? (
                          <SidebarMenuButton
                            tooltip={expanded ? "" : item.title}
                            aria-label={item.title}
                            onClick={() => openNotifications(true)}
                            className={cn(
                              navRow,
                              !expanded && "justify-center",
                            )}
                          >
                            <span className="relative inline-flex shrink-0">
                              <ItemIcon className="size-4" />
                              {!expanded && badgeDot}
                            </span>
                            {expanded && <span>{item.title}</span>}
                            {badgeCount}
                          </SidebarMenuButton>
                        ) : (
                          <SidebarMenuButton
                            asChild
                            tooltip={expanded ? "" : item.title}
                            className={cn(
                              navRow,
                              !expanded && "justify-center",
                              isItemActive &&
                                (expanded
                                  ? navRowActive
                                  : "bg-sidebar-accent text-sidebar-accent-foreground [&_svg:first-child]:text-primary"),
                            )}
                          >
                            <Link
                              href={item.url}
                              aria-label={item.title}
                              aria-current={isItemActive ? "page" : undefined}
                            >
                              <span className="relative inline-flex shrink-0">
                                <ItemIcon className="size-4" />
                                {!expanded && badgeDot}
                              </span>
                              {expanded && <span>{item.title}</span>}
                              {badgeCount}
                            </Link>
                          </SidebarMenuButton>
                        )}
                      </SidebarMenuItem>
                    </Collapsible>
                  );
                })}
              </SidebarMenu>
            </SidebarGroup>
          </SidebarContent>
        </Sidebar>

        {isMobile && mobileTabs.tabs.length > 0 && (
          <nav
            aria-label="Primary"
            className="bg-background fixed inset-x-0 bottom-0 z-40 border-t"
          >
            <ul className="flex items-stretch pr-[max(0.25rem,env(safe-area-inset-right))] pb-[max(0.25rem,env(safe-area-inset-bottom))] pl-[max(0.25rem,env(safe-area-inset-left))]">
              {mobileTabs.tabs.map((tab) => {
                const TabIcon = tab.icon;
                return (
                  <li key={tab.url} className="min-w-0 flex-1">
                    <Link
                      href={tab.url}
                      onClick={() => void haptics.light()}
                      aria-current={tab.active ? "page" : undefined}
                      className={cn(
                        "flex flex-col items-center justify-center gap-1 pt-2 pb-1.5 text-[11px] leading-none font-medium",
                        tab.active ? "text-primary" : "text-muted-foreground",
                      )}
                    >
                      <span
                        className={cn(
                          "relative grid h-7 w-12 place-items-center rounded-full transition-colors",
                          tab.active && "bg-primary/10",
                        )}
                      >
                        <TabIcon className="size-5" />
                        {!!tab.badge && (
                          <span className="bg-destructive ring-background absolute top-0.5 right-2.5 size-2 rounded-full ring-2" />
                        )}
                      </span>
                      <span className="max-w-full truncate px-1">
                        {tab.title}
                      </span>
                    </Link>
                  </li>
                );
              })}
              <li className="min-w-0 flex-1">
                <MoreTab active={mobileTabs.moreActive} />
              </li>
            </ul>
          </nav>
        )}
      </SidebarProvider>
    </div>
  );
}
