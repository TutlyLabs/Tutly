"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

import { moduleEnabled } from "@tutly/auth/modules";

import { useNewBadges } from "@/components/badges/use-new-badges";
import { ImpersonationBanner } from "@/components/ImpersonationBanner";
import { LayoutContent } from "@/components/LayoutContent";
import {
  activeLink,
  getAccountLinks,
  getNavigation,
  pageTitle,
  type NavFlags,
} from "@/config/navigation";
import type { SessionUser } from "@/lib/auth";
import { useFeatures } from "@/lib/use-feature";
import { useLastKnown } from "@/lib/use-last-known";
import { useLayout } from "@/providers/layout-provider";
import { api } from "@/trpc/react";

import { CourseMarksProvider } from "./CourseMarksProvider";
import { HeadingProvider, useHeadingOverride } from "./heading";
import { OfflineLine } from "./OfflineLine";
import { Sidebar } from "./Sidebar";
import { TabBar } from "./TabBar";
import { TopBar } from "./TopBar";
import { UsedByCollege } from "./UsedByCollege";

const Search = dynamic(() => import("./Search").then((m) => m.Search));

export interface ShellProps
  extends Omit<NavFlags, "schedule" | "code" | "league" | "files"> {
  user: SessionUser;
  impersonating?: boolean;
  children: React.ReactNode;
}

export function Shell(props: ShellProps) {
  return (
    <HeadingProvider>
      <CourseMarksProvider>
        <Frame {...props} />
      </CourseMarksProvider>
    </HeadingProvider>
  );
}

function Frame({
  user,
  impersonating,
  integrations,
  assistant,
  children,
}: ShellProps) {
  const pathname = usePathname();
  const { hideHeader, hideSidebar, forceClose } = useLayout();
  const [search, setSearch] = useState<"never" | "open" | "closed">("never");

  const isStudent = user.role === "STUDENT";
  useNewBadges({ isStudent });
  const { data: menu } = api.menu.student.useQuery(undefined, {
    enabled: isStudent,
    staleTime: 60_000,
  });
  const { data: staffMenu } = api.menu.staff.useQuery(undefined, {
    enabled: user.role === "INSTRUCTOR" || user.role === "MENTOR",
    staleTime: 60_000,
  });
  // Nothing is planned in most courses, so students see it only when it is.
  const schedule = !isStudent || (menu?.planned ?? false);
  // Most students learn to code, so these links do not wait for the answer.
  const isLearningCode = !isStudent || (menu?.usesCode ?? true);

  // What the college does not use is in nobody's menu.
  const collegeCodes = moduleEnabled(user.organization, "code");
  const files = moduleEnabled(user.organization, "files");
  const code = collegeCodes && isLearningCode;

  const features = useFeatures();
  const league = useLastKnown(
    "menuHasLeague",
    features.isPending ? undefined : features.has("engagement.league"),
  );

  const groups = useMemo(
    () =>
      getNavigation(user.role, {
        integrations,
        assistant,
        schedule,
        code,
        league,
        files,
      }),
    [user.role, integrations, assistant, schedule, code, league, files],
  );
  // Nothing is left out here, so that every page can be found.
  const everything = useMemo(
    () => [
      ...getNavigation(user.role, {
        integrations,
        assistant,
        league,
        files,
        code: collegeCodes,
      }),
      { id: "account", links: getAccountLinks(user.role) },
    ],
    [user.role, integrations, assistant, league, files, collegeCodes],
  );
  const onDesktop = useMemo(
    () =>
      groups.map((group) => ({
        ...group,
        links: group.links.filter((link) => !link.phoneOnly),
      })),
    [groups],
  );
  const activeUrl = activeLink(groups, pathname)?.url;
  const heading = useHeadingOverride();
  const { title, back } = heading ?? pageTitle(everything, pathname);
  const home = groups[0]?.links[0]?.url ?? "/dashboard";

  const { data: unread } = api.chat.getUnreadCount.useQuery(undefined, {
    refetchInterval: 30_000,
  });
  const counts = {
    "/community": unread?.count ?? 0,
    "/assignments": menu?.openWork ?? 0,
    "/tutor/attendance": staffMenu?.withoutAttendance ?? 0,
    "/tutor/assignments/submissions": staffMenu?.toMark ?? 0,
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "k" || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      setSearch((now) => (now === "open" ? "closed" : "open"));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Tabs and menus take the focus by script, which shows a ring for a mouse too.
  useEffect(() => {
    const root = document.documentElement;
    const onPointer = () => root.toggleAttribute("data-pointer", true);
    const onKey = () => root.toggleAttribute("data-pointer", false);
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, []);

  return (
    <div className="bg-background flex h-dvh w-full overflow-hidden">
      <a
        href="#main-content"
        className="bg-primary text-primary-foreground sr-only z-[100] rounded-full px-4 py-2 font-semibold focus:not-sr-only focus:absolute focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      {!hideSidebar && (
        <Sidebar
          user={user}
          groups={onDesktop}
          activeUrl={activeUrl}
          counts={counts}
          narrowOnly={forceClose}
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        {impersonating && <ImpersonationBanner user={user} />}
        {!hideHeader && (
          <TopBar
            user={user}
            title={title}
            back={back}
            home={home}
            isHome={pathname === "/dashboard"}
            onSearch={() => setSearch("open")}
          />
        )}
        <OfflineLine />
        <LayoutContent>
          <UsedByCollege user={user} pathname={pathname}>
            {children}
          </UsedByCollege>
        </LayoutContent>
      </div>
      {!hideSidebar && (
        <TabBar
          groups={groups}
          activeUrl={activeUrl}
          counts={counts}
          onSearch={() => setSearch("open")}
        />
      )}
      {search !== "never" && (
        <Search
          menu={groups}
          everything={everything}
          isStaff={!isStudent}
          open={search === "open"}
          onOpenChange={(open) => setSearch(open ? "open" : "closed")}
        />
      )}
    </div>
  );
}
