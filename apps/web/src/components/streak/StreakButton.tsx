"use client";

import { useState } from "react";
import { Flame } from "lucide-react";

import { useIsMobile } from "@tutly/hooks";
import { Popover, PopoverContent, PopoverTrigger } from "@tutly/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@tutly/ui/sheet";

import { Tooltip, TooltipContent, TooltipTrigger } from "@tutly/ui/tooltip";

import { StreakPanel } from "./StreakPanel";
import { useStreak } from "./use-streak";
import { streakLabel } from "./words";

/** The panel is read first, so no choice in it starts with the focus. */
const focusPanel = (event: Event) => {
  event.preventDefault();
  (event.currentTarget as HTMLElement).focus();
};

/** The number in the top bar. It is not there for staff, or while it is off. */
export function StreakButton({ isStudent }: { isStudent: boolean }) {
  const streak = useStreak({ isStudent });
  const isMobile = useIsMobile();
  const [isOpen, setOpen] = useState(false);
  if (!streak) return null;
  const { run } = streak;
  const label = streakLabel(streak);

  const button = (
    <button
      type="button"
      aria-label={label}
      className="hover:bg-soft data-[state=open]:bg-soft relative flex h-10.5 shrink-0 cursor-pointer items-center gap-1 rounded-full px-2.5 font-semibold transition-colors duration-150 after:absolute after:-inset-0.5"
    >
      <Flame
        className="size-4.75"
        fill={run > 0 ? "currentColor" : "none"}
        aria-hidden
      />
      {run > 0 && (
        <span aria-hidden>
          {run}
          <span className="hidden md:inline">
            {run === 1 ? " day" : " days"}
          </span>
        </span>
      )}
    </button>
  );
  const panel = <StreakPanel streak={streak} onLeave={() => setOpen(false)} />;

  return isMobile ? (
    <Sheet open={isOpen} onOpenChange={setOpen}>
      <SheetTrigger asChild>{button}</SheetTrigger>
      <SheetContent
        side="bottom"
        onOpenAutoFocus={focusPanel}
        className="rounded-t-dialog block p-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] *:data-[slot=close]:sr-only"
      >
        <SheetTitle className="sr-only">Your streak</SheetTitle>
        <SheetDescription className="sr-only">
          This week and how many days a week you want to learn
        </SheetDescription>
        {panel}
      </SheetContent>
    </Sheet>
  ) : (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>{button}</PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      <PopoverContent
        align="end"
        sideOffset={8}
        collisionPadding={16}
        className="w-88 p-5"
        onOpenAutoFocus={focusPanel}
      >
        {panel}
      </PopoverContent>
    </Popover>
  );
}
