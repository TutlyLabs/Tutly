"use client";

import { Flame } from "lucide-react";

import { api } from "@/trpc/react";
import { cn } from "@tutly/utils";
import { dayKeyOf, PACES } from "@tutly/utils/engagement";

import type { Streak } from "./words";
import { EasyToday, useEasyThing } from "./EasyToday";
import { isTodayDone } from "./use-streak";
import { WeekDays } from "./WeekDays";
import { daysText, weekLine } from "./words";

export function StreakPanel({
  streak,
  onLeave,
}: {
  streak: Streak;
  onLeave: () => void;
}) {
  const { run, bestRun, week } = streak;
  const { thing, codes } = useEasyThing();
  const { fact, next } = weekLine(streak, dayKeyOf(new Date()), {
    hasEasyThing: thing !== null,
    codes,
  });
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="text-title flex items-center gap-2 text-[1.375rem]">
          <Flame
            className="size-5.5"
            fill={run > 0 ? "currentColor" : "none"}
            aria-hidden
          />
          {run > 0
            ? daysText(run)
            : bestRun > 0
              ? "This week"
              : "Your first day"}
        </h2>
        {bestRun > run && (
          <p className="text-muted-foreground text-small">
            Your longest: {bestRun}
          </p>
        )}
      </div>
      <WeekDays
        isGoalReached={week.target > 0 && week.activeDays >= week.target}
        days={week.days.map(({ day, isActive, protectedBy }) => ({
          day,
          isActive,
          free:
            protectedBy === "HOLIDAY"
              ? ("HOLIDAY" as const)
              : protectedBy && ("OUTSIDE" as const),
        }))}
      />
      <p className="text-muted-foreground mt-3.5 text-[0.90625rem]">
        {fact && <b className="text-foreground font-semibold">{fact} </b>}
        {next}
      </p>
      {thing && !isTodayDone(streak) && (
        <EasyToday thing={thing} onLeave={onLeave} />
      )}
      <DaysAWeek streak={streak} />
      <p className="text-muted-foreground text-small mt-3.5">
        A day counts with {streak.doClassesCount && "a class, "}something handed
        in, or ten minutes with {codes ? "notes or code" : "notes"}. You never
        need every day.
      </p>
    </>
  );
}

function DaysAWeek({ streak }: { streak: Streak }) {
  const { pace, nextPace } = streak;
  const utils = api.useUtils();
  const { mutate, isPending, variables } = api.engagement.setPace.useMutation({
    onSuccess: () => utils.engagement.streak.invalidate(),
  });
  const chosen = isPending ? variables.pace : (nextPace ?? pace);
  return (
    <fieldset
      disabled={isPending}
      className="mt-4 flex items-center justify-between gap-4 border-t border-(--line) pt-4"
    >
      <legend className="sr-only">Days a week</legend>
      <p>
        <span aria-hidden className="block font-medium">
          Days a week
        </span>
        {nextPace !== null && !isPending && (
          <span className="text-muted-foreground text-small block">
            {nextPace} from Monday
          </span>
        )}
      </p>
      <span className="bg-soft flex rounded-full p-1">
        {PACES.map((days) => (
          <label
            key={days}
            className={cn(
              "has-focus-visible:ring-ring relative grid h-8 w-11 cursor-pointer place-items-center rounded-full font-semibold after:absolute after:inset-x-0 after:-inset-y-1.5 has-focus-visible:ring-2",
              days === chosen
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <input
              type="radio"
              name="days-a-week"
              className="sr-only"
              checked={days === chosen}
              onChange={() => mutate({ pace: days })}
            />
            {days}
          </label>
        ))}
      </span>
    </fieldset>
  );
}
