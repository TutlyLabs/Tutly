"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell as BellIcon, ChevronRight } from "lucide-react";

import { NoticeList } from "@/components/notices/NoticeList";
import { useNotices, useUnread } from "@/components/notices/use-notices";
import { Popover, PopoverContent, PopoverTrigger } from "@tutly/ui/popover";
import { cn } from "@tutly/utils";

const ROUND =
  "relative grid shrink-0 cursor-pointer place-items-center rounded-full";

function Face({ unread }: { unread: number }) {
  return (
    <>
      <BellIcon className="size-5.5 md:size-5.25" aria-hidden />
      {unread > 0 && (
        <span
          aria-hidden
          className="bg-foreground text-background ring-background absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[0.625rem] font-semibold ring-2 md:-top-0.5 md:-right-0.5"
        >
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </>
  );
}

/** A panel on a desktop. On a phone it leads to the page. */
export function Bell() {
  const [open, setOpen] = useState(false);
  const unread = useUnread();
  const label = unread > 0 ? `Notifications, ${unread} new` : "Notifications";
  return (
    <>
      <Link
        href="/notifications"
        aria-label={label}
        className={cn(ROUND, "-mx-2.5 size-11 md:hidden")}
      >
        <Face unread={unread} />
      </Link>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          aria-label={label}
          className={cn(
            ROUND,
            "bg-soft hidden size-10.5 transition-colors duration-150 after:absolute after:-inset-0.5 hover:bg-(--quiet-hover) md:grid",
          )}
        >
          <Face unread={unread} />
        </PopoverTrigger>
        <PopoverContent
          align="end"
          sideOffset={10}
          aria-label="Notifications"
          // The panel itself, not its first button.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}
          className="rounded-panel bg-raised flex max-h-[min(44rem,calc(100dvh-6.5rem))] w-110 max-w-[calc(100vw-2rem)] flex-col p-0"
        >
          <Panel unread={unread} onClose={() => setOpen(false)} />
        </PopoverContent>
      </Popover>
    </>
  );
}

function Panel({ unread, onClose }: { unread: number; onClose: () => void }) {
  const notices = useNotices();
  return (
    <>
      <header className="flex items-center justify-between gap-3 px-5 pt-4.5">
        <h1 className="text-section">Notifications</h1>
        {unread > 0 && (
          <button
            type="button"
            onClick={notices.markAll}
            className="text-muted-foreground hover:text-foreground text-small relative cursor-pointer font-medium transition-colors duration-150 after:absolute after:-inset-2.5"
          >
            Mark all as read
          </button>
        )}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-2">
        <NoticeList
          notices={notices}
          inPanel
          onOpen={onClose}
          empty={
            <p className="text-muted-foreground py-9 text-center text-balance">
              Nothing yet. New classes, marks and messages show here.
            </p>
          }
        />
      </div>
      <Link
        href="/notifications"
        onClick={onClose}
        className="text-muted-foreground hover:text-foreground text-small border-line mx-5 flex items-center justify-center gap-1 border-t py-3.5 font-medium transition-colors duration-150"
      >
        All notifications
        <ChevronRight className="size-4" aria-hidden />
      </Link>
    </>
  );
}
