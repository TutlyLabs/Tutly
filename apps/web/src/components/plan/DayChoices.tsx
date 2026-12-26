"use client";

import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, CalendarDays, Inbox, Sun, Sunrise } from "lucide-react";

import { capital, dayMonthWords, weekdayName } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import type { DayKey } from "@tutly/utils/engagement";
import { addDays, dayKeyOf, weekdayOf } from "@tutly/utils/engagement";

import { MonthGrid } from "./MonthGrid";
import { dateWords, instantOf } from "./words";

interface Choice {
  icon: LucideIcon;
  name: string;
  detail: string;
  day: DayKey | null;
}

/** The usual answers, without the one that is already chosen. */
function choicesOf(value: DayKey | null | undefined, today: DayKey): Choice[] {
  const weekday = weekdayOf(today);
  const tomorrow = addDays(today, 1);
  // On a Friday, "Tomorrow" says it already. On a weekend it is over.
  const saturday = weekday < 5 ? addDays(today, 6 - weekday) : null;
  const monday = addDays(today, 8 - weekday);
  const name = (day: DayKey) => capital(weekdayName(instantOf(day)));
  const choices: (Choice | null)[] = [
    { icon: Sun, name: "Today", detail: name(today), day: today },
    { icon: Sunrise, name: "Tomorrow", detail: name(tomorrow), day: tomorrow },
    saturday === null
      ? null
      : {
          icon: CalendarDays,
          name: "Saturday",
          detail: dayMonthWords(instantOf(saturday)),
          day: saturday,
        },
    monday === tomorrow
      ? null
      : {
          icon: ArrowRight,
          name: "Next week",
          detail: dateWords(monday),
          day: monday,
        },
    { icon: Inbox, name: "Later", detail: "No day", day: null },
  ];
  return choices.filter(
    (choice): choice is Choice => choice !== null && choice.day !== value,
  );
}

/** Another day: the usual answers, and a month for all others. */
export function DayChoices({
  value,
  now,
  onChoose,
}: {
  /** The day it has. Undefined when several are moved. */
  value?: DayKey | null;
  now: Date;
  onChoose: (day: DayKey | null) => void;
}) {
  const [isChoosing, setChoosing] = useState(false);
  const today = dayKeyOf(now);
  if (isChoosing) {
    return (
      <div className="p-2">
        <MonthGrid value={value ?? null} today={today} onChoose={onChoose} />
      </div>
    );
  }
  return (
    <>
      <ul>
        {choicesOf(value, today).map(({ icon: Icon, name, detail, day }) => (
          <li key={name}>
            <button
              type="button"
              onClick={() => onChoose(day)}
              className="text-small flex h-11 w-full cursor-pointer items-center gap-3 rounded-[0.6875rem] px-3 text-left outline-none hover:bg-(--ghost-hover) focus-visible:bg-(--ghost-hover) max-md:h-13 max-md:text-base"
            >
              <Icon className="text-muted-foreground size-4.5" aria-hidden />
              <b className="font-[550]">{name}</b>
              <span className="text-muted-foreground ml-auto truncate text-[0.84375rem] max-md:text-[0.9375rem]">
                {detail}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Button
        variant="secondary"
        className="mt-1.5 w-full max-md:mt-3 max-md:h-12"
        onClick={() => setChoosing(true)}
      >
        <CalendarDays />
        Choose a day
      </Button>
    </>
  );
}
