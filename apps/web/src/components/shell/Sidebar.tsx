"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, PanelLeft } from "lucide-react";

import type { NavGroup } from "@/config/navigation";
import type { SessionUser } from "@/lib/auth";
import { Tooltip, TooltipContent, TooltipTrigger } from "@tutly/ui/tooltip";
import { cn } from "@tutly/utils";

import { AccountMenu } from "./AccountMenu";
import { Brand } from "./Brand";
import { NavRow } from "./NavRow";

const OPEN_KEY = "sidebarOpen";
const FOLDS_KEY = "sidebarFolds";

function readFolds(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(FOLDS_KEY) ?? "{}") as Record<
      string,
      boolean
    >;
  } catch {
    return {};
  }
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

export function Sidebar({
  user,
  groups,
  activeUrl,
  counts,
  narrowOnly,
}: {
  user: SessionUser;
  groups: NavGroup[];
  activeUrl?: string;
  counts: Record<string, number>;
  /** The page needs the width: icons only. */
  narrowOnly: boolean;
}) {
  const [wide, setWide] = useState(() => {
    const saved = localStorage.getItem(OPEN_KEY);
    return saved === null ? window.innerWidth >= 1024 : saved === "true";
  });
  const [folds, setFolds] = useState(readFolds);
  const nav = useRef<HTMLElement>(null);

  useEffect(() => {
    nav.current
      ?.querySelector("[aria-current]")
      ?.scrollIntoView({ block: "nearest" });
  }, [activeUrl]);

  const toggle = () => {
    localStorage.setItem(OPEN_KEY, String(!wide));
    setWide(!wide);
  };

  useEffect(() => {
    if (narrowOnly) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "b" || !(event.metaKey || event.ctrlKey)) return;
      if (isTyping(event.target)) return;
      event.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const compact = narrowOnly || !wide;
  const home = groups[0]?.links[0]?.url ?? "/dashboard";

  const toggleButton = !narrowOnly && (
    <button
      type="button"
      onClick={toggle}
      aria-label={wide ? "Make the menu narrow" : "Make the menu wide"}
      aria-expanded={wide}
      className={cn(
        "text-muted-foreground hover:bg-soft hover:text-foreground grid size-8 shrink-0 cursor-pointer place-items-center rounded-full transition-[color,background-color,opacity] duration-150",
        wide &&
          "ml-auto opacity-0 group-hover/sidebar:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100",
      )}
    >
      <PanelLeft className="size-4.5" aria-hidden />
    </button>
  );

  return (
    <aside
      className={cn(
        "group/sidebar hidden max-h-[900px] shrink-0 flex-col pt-[calc(1.5rem+env(safe-area-inset-top))] pb-5 pl-[max(0.875rem,env(safe-area-inset-left))] md:flex",
        compact ? "w-17 items-center pr-3.5" : "w-55 pr-3.5 pl-5.5",
      )}
    >
      <div
        className={cn(
          "mb-6 flex items-center",
          compact ? "flex-col gap-3" : "px-2",
        )}
      >
        <Brand href={home} logo={user.organization?.logo} compact={compact} />
        {toggleButton}
      </div>

      <nav
        ref={nav}
        aria-label="Main"
        className={cn(
          "-mx-1 min-h-0 flex-1 scroll-pb-8 [scrollbar-width:none] space-y-6 overflow-y-auto [mask-image:linear-gradient(#000_calc(100%-1.25rem),#0000)] px-1 pb-4",
          compact && "space-y-4",
        )}
      >
        {groups.map((group) => {
          const open =
            compact ||
            !group.folded ||
            (folds[group.id] ??
              group.links.some((link) => link.url === activeUrl));
          return (
            <div key={group.id}>
              {group.title && !compact && (
                <GroupTitle
                  group={group}
                  open={open}
                  onToggle={() => {
                    const next = { ...folds, [group.id]: !open };
                    localStorage.setItem(FOLDS_KEY, JSON.stringify(next));
                    setFolds(next);
                  }}
                />
              )}
              {open && (
                <ul id={`nav-${group.id}`}>
                  {group.links.map((link) => {
                    const row = (
                      <NavRow
                        link={link}
                        current={link.url === activeUrl}
                        count={counts[link.url]}
                        compact={compact}
                      />
                    );
                    return (
                      <li key={link.url}>
                        {compact ? (
                          <Tooltip>
                            <TooltipTrigger asChild>{row}</TooltipTrigger>
                            <TooltipContent side="right" sideOffset={8}>
                              {link.title}
                            </TooltipContent>
                          </Tooltip>
                        ) : (
                          row
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>

      <AccountMenu user={user} variant={compact ? "avatar" : "row"} />
    </aside>
  );
}

function GroupTitle({
  group,
  open,
  onToggle,
}: {
  group: NavGroup;
  open: boolean;
  onToggle: () => void;
}) {
  const look = "text-muted-foreground px-3 pb-1.5 text-[0.8125rem] leading-5";
  if (!group.folded) return <p className={look}>{group.title}</p>;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={`nav-${group.id}`}
      className={cn(
        look,
        "hover:text-foreground flex w-full cursor-pointer items-center gap-1 rounded-full transition-colors duration-150",
      )}
    >
      {group.title}
      <ChevronDown
        aria-hidden
        className={cn(
          "size-3.5 transition-transform duration-150",
          !open && "-rotate-90",
        )}
      />
    </button>
  );
}
