"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useTimer } from "@/lib/focus/use-focus";
import { FOCUS } from "@/lib/planner/hrefs";
import { useHasPlan } from "@/lib/planner/PlannerProvider";
import { ROOM } from "@/lib/rooms/hrefs";
import { useSeat } from "@/lib/rooms/seat";
import { cn } from "@tutly/utils";

import { AnswerCard } from "./Answer";
import { TimerButton } from "./TimerButton";
import { TimerRing } from "./TimerRing";
import { clockFace, shortName, smallWords } from "./words";

const HOME = "/dashboard";

/** Where the page itself shows it. */
function useIsShown(roomId: string | null | undefined): boolean {
  const pathname = usePathname();
  const seat = useSeat();
  return (
    pathname === FOCUS ||
    (pathname === ROOM && Boolean(roomId) && seat?.roomId === roomId)
  );
}

/** In the top bar of every page that does not show the timer itself. */
export function TopTimer() {
  return useHasPlan() ? <Pill /> : null;
}

function Pill() {
  const timer = useTimer();
  const isShown = useIsShown(timer?.session.roomId);
  // The home has a panel for it.
  const isHome = usePathname() === HOME;
  if (!timer || isShown || isHome) return null;
  const { phase, leftSec, share, session } = timer;
  return (
    <div className="relative mr-0.5 hidden md:block">
      <div className="bg-soft flex h-10.5 items-center rounded-full pr-1.75 pl-2.25 text-[0.90625rem]">
        <Link href={FOCUS} className="flex items-center gap-2.25 rounded-full">
          <TimerRing
            size={26}
            width={3.5}
            share={share}
            isQuiet={phase !== "RUNS"}
          />
          <b
            className={cn(
              "font-[650] tabular-nums",
              phase === "PAUSED" && "text-muted-foreground",
            )}
          >
            {clockFace(leftSec)}
          </b>
          <span className="text-muted-foreground max-w-48 truncate max-lg:hidden">
            {phase === "RUNS" || phase === "PAUSED"
              ? shortName(session.title)
              : smallWords(timer)}
          </span>
        </Link>
        <TimerButton
          phase={phase}
          className="ml-1 size-7 after:absolute after:-inset-1.5 [&_svg]:size-3.75"
        />
      </div>
      <AnswerCard
        timer={timer}
        className="absolute top-[calc(100%+0.625rem)] right-0 w-90"
      />
    </div>
  );
}

/** Above the tabs of a phone, also on the home. */
export function PhoneTimer() {
  return useHasPlan() ? <Strip /> : null;
}

function Strip() {
  const timer = useTimer();
  const isShown = useIsShown(timer?.session.roomId);
  if (!timer || isShown) return null;
  const { phase, leftSec, share, session } = timer;
  return (
    <div
      data-slot="phone-timer"
      className="fixed inset-x-2 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 md:hidden"
    >
      <AnswerCard timer={timer} className="mb-2" />
      <div className="bg-raised shadow-float border-line flex h-14 items-center rounded-[1.125rem] border pr-1.5 pl-2.75">
        <Link href={FOCUS} className="flex min-w-0 flex-1 items-center gap-3">
          <TimerRing
            size={34}
            width={4}
            share={share}
            isQuiet={phase !== "RUNS"}
          />
          <span className="min-w-0 leading-tight">
            <b className="block font-[650] tabular-nums">
              {clockFace(leftSec)}
            </b>
            <span className="text-muted-foreground block truncate text-[0.84375rem]">
              {phase === "RUNS" ? shortName(session.title) : smallWords(timer)}
            </span>
          </span>
        </Link>
        <TimerButton phase={phase} className="size-11 [&_svg]:size-4.5" />
      </div>
    </div>
  );
}
