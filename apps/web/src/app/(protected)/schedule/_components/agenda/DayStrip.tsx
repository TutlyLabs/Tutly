"use client";

import { useLayoutEffect, useRef } from "react";

import { cn } from "@tutly/utils";
import type { DayKey } from "@tutly/utils/engagement";
import { addDays, daysOfWeek, weekKeyOfDay } from "@tutly/utils/engagement";

import type { DaysOf } from "./MonthCard";
import { monthOf, monthTitle } from "./items";
import { dayLabel, Dots, WEEKDAYS } from "./MonthCard";

const BEFORE = 8;
const AFTER = 16;

export const stripWeeks = (today: DayKey) =>
  Array.from({ length: BEFORE + 1 + AFTER }, (_, index) =>
    addDays(weekKeyOfDay(today), 7 * (index - BEFORE)),
  );

/** The week on a phone. Swiping shows the weeks before and after. */
export function DayStrip({
  today,
  selected,
  byDay,
  onDay,
}: {
  today: DayKey;
  selected: DayKey | null;
  byDay: DaysOf;
  onDay: (day: DayKey) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const weeks = stripWeeks(today);
  const start = weeks.indexOf(weekKeyOfDay(selected ?? today));
  // Only on opening: afterwards it stays where it was moved to.
  const first = useRef(start < 0 ? BEFORE : start);
  useLayoutEffect(() => {
    const box = ref.current;
    if (box) box.scrollLeft = first.current * box.clientWidth;
  }, []);

  return (
    <div
      ref={ref}
      className="mb-2 flex snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto overscroll-x-contain"
    >
      {weeks.map((week) => (
        <ol
          key={week}
          className="grid w-full shrink-0 snap-start snap-always grid-cols-7"
        >
          {daysOfWeek(week).map((day, index) => {
            const isFirst = day.endsWith("-01");
            return (
              <li key={day}>
                <button
                  type="button"
                  onClick={() => onDay(day)}
                  aria-label={dayLabel(day, byDay.get(day)?.length ?? 0)}
                  aria-pressed={day === selected}
                  aria-current={day === today ? "date" : undefined}
                  className="flex w-full flex-col items-center gap-1 pb-1"
                >
                  <span
                    className={cn(
                      "text-muted-foreground text-[0.78125rem]",
                      isFirst && "text-foreground font-semibold",
                    )}
                  >
                    {isFirst
                      ? monthTitle(monthOf(day)).slice(0, 3)
                      : WEEKDAYS[index]?.charAt(0)}
                  </span>
                  <span
                    className={cn(
                      "grid size-9.5 place-items-center rounded-full font-[550]",
                      day === selected && "bg-soft",
                      day === today && "bg-primary text-primary-foreground",
                      day === today &&
                        day === selected &&
                        "ring-foreground ring-offset-background ring-[1.5px] ring-offset-2",
                    )}
                  >
                    {Number(day.slice(8))}
                  </span>
                  <Dots count={Math.min(1, byDay.get(day)?.length ?? 0)} />
                </button>
              </li>
            );
          })}
        </ol>
      ))}
    </div>
  );
}
