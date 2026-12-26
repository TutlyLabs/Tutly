"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { Menu, Plus, Search } from "lucide-react";

import { useAddTodo } from "@/components/plan/AddTodo";
import type { NavGroup, NavLink } from "@/config/navigation";
import { getTabs } from "@/config/navigation";
import { haptics } from "@/lib/haptics";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@tutly/ui/sheet";
import { cn } from "@tutly/utils";

import { NavRow } from "./NavRow";

const SHORT: Record<string, string> = {
  "/assignments": "Work",
  "/tutor/assignments/submissions": "Submissions",
};

const TAB =
  "relative flex h-16 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-[3px] text-[0.71875rem] leading-4";

export function TabBar({
  groups,
  activeUrl,
  counts,
  onSearch,
}: {
  groups: NavGroup[];
  activeUrl?: string;
  counts: Record<string, number>;
  onSearch: () => void;
}) {
  const [open, setOpen] = useState(false);
  const addTodo = useAddTodo();
  // The plus takes the place of the last tab, which moves to "More".
  const tabs = addTodo ? getTabs(groups).slice(0, 3) : getTabs(groups);
  const inTabs = (link: NavLink) => tabs.some((tab) => tab.url === link.url);
  const rest = groups
    .map((group) => ({
      ...group,
      links: group.links.filter((link) => !inTabs(link)),
    }))
    .filter((group) => group.links.length > 0);
  const inRest = rest.some((group) =>
    group.links.some((link) => link.url === activeUrl),
  );
  const news = rest.some((group) =>
    group.links.some((link) => counts[link.url]),
  );

  return (
    <>
      <nav
        aria-label="Main"
        className="bg-background border-line fixed inset-x-0 bottom-0 z-40 flex border-t pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] md:hidden"
      >
        {tabs.map(({ title, url, icon: Icon }, index) => {
          const current = url === activeUrl;
          const tab = (
            <Link
              key={url}
              href={url}
              onClick={() => void haptics.light()}
              aria-current={current ? "page" : undefined}
              className={cn(
                TAB,
                current
                  ? "text-foreground font-[650]"
                  : "text-muted-foreground",
              )}
            >
              <Icon className="size-5.5" aria-hidden />
              <span className="max-w-full truncate px-0.5">
                {SHORT[url] ?? title}
              </span>
            </Link>
          );
          if (!addTodo || index !== 2) return tab;
          return (
            <Fragment key={url}>
              <button
                type="button"
                aria-label="Add a todo"
                onClick={() => {
                  void haptics.light();
                  addTodo();
                }}
                className={TAB}
              >
                <span className="bg-soft text-foreground grid size-11 place-items-center rounded-full">
                  <Plus className="size-6" aria-hidden />
                </span>
              </button>
              {tab}
            </Fragment>
          );
        })}
        {rest.length > 0 && (
          <button
            type="button"
            aria-expanded={open}
            aria-label={news ? "More, with something new" : undefined}
            onClick={() => {
              void haptics.light();
              setOpen(true);
            }}
            className={cn(
              TAB,
              inRest ? "text-foreground font-[650]" : "text-muted-foreground",
            )}
          >
            <span className="relative">
              <Menu className="size-5.5" aria-hidden />
              {news && (
                <span className="bg-foreground ring-background absolute -top-0.5 -right-1 size-2 rounded-full ring-2" />
              )}
            </span>
            More
          </button>
        )}
      </nav>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          aria-describedby={undefined}
          className="rounded-t-dialog max-h-[calc(100dvh-env(safe-area-inset-top)-1.5rem)] gap-0 overflow-y-auto border-0 px-4 pb-[max(1.125rem,env(safe-area-inset-bottom))]"
        >
          <SheetHeader className="px-1 pt-5 pb-3">
            <SheetTitle className="text-title text-[1.375rem]">More</SheetTitle>
          </SheetHeader>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onSearch();
            }}
            className="bg-track text-muted-foreground flex h-11 shrink-0 cursor-pointer items-center gap-3 rounded-full px-3.5"
          >
            <Search className="size-[1.1875rem]" aria-hidden />
            Search
          </button>
          {rest.map((group) => (
            <div key={group.id} className="mt-4">
              {group.title && (
                <p className="text-muted-foreground px-3 pb-1 text-[0.8125rem]">
                  {group.title}
                </p>
              )}
              <ul className="grid grid-cols-2 gap-x-2">
                {group.links.map((link) => (
                  <li key={link.url} className="min-w-0">
                    <NavRow
                      link={link}
                      current={link.url === activeUrl}
                      count={counts[link.url]}
                      onNavigate={() => setOpen(false)}
                      className="h-11"
                    />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </SheetContent>
      </Sheet>
    </>
  );
}
