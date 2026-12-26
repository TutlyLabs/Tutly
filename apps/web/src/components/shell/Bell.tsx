"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell as BellIcon, SlidersHorizontal } from "lucide-react";

import { NoticeList } from "@/components/notices/NoticeList";
import { useNotices, useUnread } from "@/components/notices/use-notices";
import {
  SETTINGS_PATH,
  useHasNoticeSettings,
} from "@/components/notices/use-notice-settings";
import { Popover, PopoverContent, PopoverTrigger } from "@tutly/ui/popover";
import { cn } from "@tutly/utils";

const PAGE = "/notifications";
const ROUND =
  "relative grid shrink-0 cursor-pointer place-items-center rounded-full";
const ON_PHONE = cn(ROUND, "-mx-2.5 size-11 md:hidden");

/** One dot and never a number: a number that grows is pressure. */
function Face({ hasNew }: { hasNew: boolean }) {
  return (
    <>
      <BellIcon className="size-5.5 md:size-5.25" aria-hidden />
      {hasNew && (
        <span
          aria-hidden
          className="bg-foreground ring-background md:ring-soft absolute top-2.5 right-2.5 size-1.75 rounded-full ring-2"
        />
      )}
    </>
  );
}

/** A panel on a desktop. On a phone it leads to the page. */
export function Bell() {
  const [open, setOpen] = useState(false);
  const isPage = usePathname() === PAGE;
  const hasSettings = useHasNoticeSettings();
  const unread = useUnread();
  const label = unread > 0 ? `Notifications, ${unread} new` : "Notifications";
  const face = <Face hasNew={unread > 0} />;
  return (
    <>
      {!isPage && (
        <Link href={PAGE} aria-label={label} className={ON_PHONE}>
          {face}
        </Link>
      )}
      {isPage && hasSettings && (
        <Link
          href={SETTINGS_PATH}
          aria-label="Notification settings"
          className={ON_PHONE}
        >
          <SlidersHorizontal className="size-5.25" aria-hidden />
        </Link>
      )}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          aria-label={label}
          className={cn(
            ROUND,
            "bg-soft hidden size-10.5 transition-colors duration-150 after:absolute after:-inset-0.5 hover:bg-(--quiet-hover) md:grid",
          )}
        >
          {face}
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
          className="rounded-panel bg-raised flex max-h-[min(41rem,calc(100dvh-6.5rem))] w-110 max-w-[calc(100vw-2rem)] flex-col overflow-hidden p-0"
        >
          <Panel hasSettings={hasSettings} onClose={() => setOpen(false)} />
        </PopoverContent>
      </Popover>
    </>
  );
}

function Panel({
  hasSettings,
  onClose,
}: {
  hasSettings: boolean;
  onClose: () => void;
}) {
  const notices = useNotices();
  return (
    <>
      <header className="flex min-h-14 shrink-0 items-center justify-between gap-3 pt-2 pr-3 pl-5">
        <h1 className="text-lg font-semibold tracking-[-0.02em]">
          Notifications
        </h1>
        {hasSettings && (
          <Link
            href={SETTINGS_PATH}
            onClick={onClose}
            aria-label="Notification settings"
            className="text-muted-foreground hover:bg-track hover:text-foreground grid size-9 place-items-center rounded-full transition-colors duration-150"
          >
            <SlidersHorizontal className="size-4.5" aria-hidden />
          </Link>
        )}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain mask-[linear-gradient(#000_calc(100%-2.25rem),#0000)] px-3 pb-6">
        <NoticeList
          notices={notices}
          inPanel
          onOpen={onClose}
          empty={<Nothing />}
        />
      </div>
    </>
  );
}

const Nothing = () => (
  <div className="grid justify-items-center px-6 pt-6 pb-5 text-center">
    <img
      src="/figures/things/speech.webp"
      alt=""
      width={72}
      height={72}
      className="mb-3 size-18"
    />
    <p className="font-semibold">Nothing new</p>
    <p className="text-muted-foreground text-[0.90625rem] text-balance">
      Marks, answers and new classes show here.
    </p>
  </div>
);
