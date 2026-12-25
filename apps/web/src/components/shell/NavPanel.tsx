"use client";

import { ChevronDown, PanelLeft, Search } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@tutly/ui/tooltip";
import { cn } from "@tutly/utils";

import { activeUrl, type NavGroup, type NavLink } from "@/config/navigation";

const rowClass =
  "group/row text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-sidebar-ring relative flex h-10 w-full cursor-pointer items-center gap-3 rounded-full text-[15px] outline-none transition-colors focus-visible:ring-2";

export function OrgMark({
  src,
  name,
  size = "md",
}: {
  src: string | null;
  name: string;
  size?: "sm" | "md";
}) {
  const [failed, setFailed] = useState(false);
  const box = size === "sm" ? "size-8" : "size-9";
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-white text-sm font-semibold text-neutral-900 ring-1 ring-black/5",
        box,
      )}
    >
      {src && !failed ? (
        <img
          src={src}
          alt=""
          className={cn("object-contain", box)}
          onError={() => setFailed(true)}
        />
      ) : (
        name.charAt(0).toUpperCase()
      )}
    </span>
  );
}

function RailTip({
  enabled,
  label,
  children,
}: {
  enabled: boolean;
  label: string;
  children: ReactNode;
}) {
  if (!enabled) return <>{children}</>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

export interface NavPanelProps {
  org: { name: string; logo: string | null };
  groups: NavGroup[];
  pathname: string;
  badges?: Record<string, number>;
  collapsed: boolean;
  onToggle: () => void;
  onSearch: () => void;
  /** Opens updates; sits next to search. */
  updates: ReactNode;
  account: ReactNode;
}

export function NavPanel({
  org,
  groups,
  pathname,
  badges = {},
  collapsed,
  onToggle,
  onSearch,
  updates,
  account,
}: NavPanelProps) {
  const active = activeUrl(groups, pathname);
  const [folds, setFolds] = useState<Record<string, boolean>>({});

  const renderLink = (link: NavLink) => {
    const current = link.url === active;
    const badge = badges[link.url] ?? 0;
    return (
      <li key={link.url}>
        <RailTip enabled={collapsed} label={link.title}>
          <Link
            href={link.url}
            aria-current={current ? "page" : undefined}
            aria-label={collapsed ? link.title : undefined}
            className={cn(
              rowClass,
              collapsed ? "justify-center px-0" : "px-3",
              current &&
                "bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary hover:text-sidebar-primary-foreground font-semibold",
            )}
          >
            <link.icon className="size-[19px] shrink-0" />
            {!collapsed && <span className="truncate">{link.title}</span>}
            {badge > 0 &&
              (collapsed ? (
                <span className="bg-destructive ring-background absolute top-1.5 right-2 size-2 rounded-full ring-2" />
              ) : (
                <span
                  className={cn(
                    "ml-auto text-xs",
                    current ? "text-current" : "text-muted-foreground",
                  )}
                >
                  {badge > 99 ? "99+" : badge}
                </span>
              ))}
          </Link>
        </RailTip>
      </li>
    );
  };

  return (
    <TooltipProvider delayDuration={200}>
      <nav
        aria-label="Main"
        className={cn(
          "bg-sidebar flex h-full shrink-0 flex-col transition-[width] duration-200",
          collapsed ? "w-[72px]" : "w-[232px]",
        )}
      >
        <div
          className={cn(
            "flex h-[68px] shrink-0 items-center gap-2.5 pt-2",
            collapsed ? "justify-center" : "pr-2 pl-5",
          )}
        >
          <Link
            href="/dashboard"
            aria-label={`${org.name}, home`}
            className="focus-visible:ring-sidebar-ring flex min-w-0 flex-1 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 data-[collapsed=true]:flex-none"
            data-collapsed={collapsed}
          >
            <OrgMark src={org.logo} name={org.name} />
            {!collapsed && (
              <span
                className="line-clamp-2 min-w-0 text-[15px] leading-[18px] font-bold tracking-[-0.03em]"
                title={org.name}
              >
                {org.name}
              </span>
            )}
          </Link>
          {!collapsed && (
            <button
              type="button"
              onClick={onToggle}
              aria-label="Collapse navigation"
              className="text-muted-foreground hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-sidebar-ring grid size-8 shrink-0 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2"
            >
              <PanelLeft className="size-[18px]" />
            </button>
          )}
        </div>

        <div className="px-3 pt-1.5">
          {collapsed && (
            <RailTip enabled label="Expand navigation">
              <button
                type="button"
                onClick={onToggle}
                aria-label="Expand navigation"
                className={cn(rowClass, "justify-center")}
              >
                <PanelLeft className="size-[18px]" />
              </button>
            </RailTip>
          )}
          <RailTip enabled={collapsed} label="Search">
            <button
              type="button"
              onClick={onSearch}
              aria-label="Search"
              className={cn(
                rowClass,
                collapsed ? "justify-center" : "bg-well px-3",
              )}
            >
              <Search className="size-[18px] shrink-0" />
              {!collapsed && (
                <>
                  <span className="text-muted-foreground font-normal">
                    Search
                  </span>
                  <kbd className="text-muted-foreground ml-auto font-sans text-xs">
                    ⌘K
                  </kbd>
                </>
              )}
            </button>
          </RailTip>
        </div>

        <div className="min-h-0 flex-1 scrollbar-none overflow-y-auto px-3 pt-3 pb-4">
          {groups.map((group) => {
            const links = group.links.filter((link) => !link.phoneOnly);
            if (links.length === 0) return null;
            const holdsActive = links.some((link) => link.url === active);
            const open =
              collapsed ||
              !group.title ||
              (folds[group.id] ?? (!group.folded || holdsActive));
            return (
              <div key={group.id} className="pb-3.5">
                {group.title &&
                  (collapsed ? (
                    <span className="bg-sidebar-border mx-3 mb-3 block h-px" />
                  ) : (
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() =>
                        setFolds((state) => ({ ...state, [group.id]: !open }))
                      }
                      className="text-muted-foreground hover:text-foreground focus-visible:ring-sidebar-ring flex h-7 w-full cursor-pointer items-center justify-between rounded-full px-3 text-[13px] outline-none focus-visible:ring-2"
                    >
                      {group.title}
                      <ChevronDown
                        aria-hidden
                        className={cn(
                          "size-3.5 transition-transform",
                          !open && "-rotate-90",
                        )}
                      />
                    </button>
                  ))}
                {open && (
                  <ul className="space-y-0.5">{links.map(renderLink)}</ul>
                )}
              </div>
            );
          })}
        </div>

        <div
          className={cn(
            "flex shrink-0 items-center gap-1 px-3 pt-2 pb-4",
            collapsed && "flex-col",
          )}
        >
          {account}
          {updates}
        </div>
      </nav>
    </TooltipProvider>
  );
}
