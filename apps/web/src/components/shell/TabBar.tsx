"use client";

import { Menu } from "lucide-react";
import Link from "next/link";

import { cn } from "@tutly/utils";

import type { NavLink } from "@/config/navigation";

const tabClass =
  "focus-visible:ring-ring flex h-14 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-xl text-[11px] leading-none font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset";

export function TabBar({
  tabs,
  active,
  badges = {},
  moreActive,
  onNavigate,
  onMore,
}: {
  tabs: NavLink[];
  active: string | undefined;
  badges?: Record<string, number>;
  moreActive: boolean;
  onNavigate?: () => void;
  onMore: () => void;
}) {
  return (
    <nav
      aria-label="Main"
      className="bg-background z-40 shrink-0 border-t pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] md:hidden"
    >
      <ul className="grid auto-cols-fr grid-flow-col px-1">
        {tabs.map((tab) => {
          const current = tab.url === active;
          return (
            <li key={tab.url}>
              <Link
                href={tab.url}
                onClick={onNavigate}
                aria-current={current ? "page" : undefined}
                className={cn(
                  tabClass,
                  current ? "text-primary" : "text-muted-foreground",
                )}
              >
                <span className="relative">
                  <tab.icon
                    className="size-[22px]"
                    fill={current ? "var(--primary-soft)" : "none"}
                  />
                  {(badges[tab.url] ?? 0) > 0 && (
                    <span className="bg-destructive ring-background absolute -top-0.5 -right-1 size-2 rounded-full ring-2" />
                  )}
                </span>
                {tab.title}
              </Link>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={onMore}
            className={cn(
              tabClass,
              moreActive ? "text-primary" : "text-muted-foreground",
            )}
          >
            <Menu className="size-[22px]" />
            More
          </button>
        </li>
      </ul>
    </nav>
  );
}
