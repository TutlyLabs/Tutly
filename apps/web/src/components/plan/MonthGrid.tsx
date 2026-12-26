import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@tutly/utils";
import type { DayKey } from "@tutly/utils/engagement";
import { addDays, dayInMonth, weekKeyOfDay } from "@tutly/utils/engagement";

import { dateWords, instantOf } from "./words";

const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
const monthName = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

const firstOf = (day: DayKey) => `${day.slice(0, 7)}-01`;
const lastOf = (day: DayKey) =>
  dayInMonth(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 31);

const ARROW =
  "text-muted-foreground hover:text-foreground relative grid size-8 cursor-pointer place-items-center rounded-full after:absolute after:-inset-1.5 disabled:cursor-default disabled:opacity-40";

/** A month to choose a day from, from today on. */
export function MonthGrid({
  value,
  today,
  onChoose,
}: {
  value: DayKey | null;
  today: DayKey;
  onChoose: (day: DayKey) => void;
}) {
  const [month, setMonth] = useState(() =>
    firstOf(value && value > today ? value : today),
  );
  const last = lastOf(month);
  const start = weekKeyOfDay(month);
  const days: DayKey[] = [];
  for (let day = start; day <= last; day = addDays(day, 1)) days.push(day);

  return (
    <div>
      <div className="flex items-center justify-between pb-1.5 pl-2">
        <p aria-live="polite" className="text-small font-semibold">
          {monthName.format(instantOf(month))}
        </p>
        <span className="flex gap-1">
          <button
            type="button"
            aria-label="Earlier month"
            disabled={month <= today}
            onClick={() => setMonth(firstOf(addDays(month, -1)))}
            className={ARROW}
          >
            <ChevronLeft className="size-4.5" />
          </button>
          <button
            type="button"
            aria-label="Later month"
            onClick={() => setMonth(addDays(last, 1))}
            className={ARROW}
          >
            <ChevronRight className="size-4.5" />
          </button>
        </span>
      </div>
      <div className="grid grid-cols-7 justify-items-center gap-y-0.5 text-center">
        {LETTERS.map((letter, index) => (
          <span
            key={index}
            aria-hidden
            className="text-muted-foreground pb-1 text-[0.78125rem]"
          >
            {letter}
          </span>
        ))}
        {days.map((day) =>
          day < month ? (
            <span key={day} />
          ) : (
            <button
              key={day}
              type="button"
              aria-label={dateWords(day)}
              aria-pressed={day === value}
              disabled={day < today}
              onClick={() => onChoose(day)}
              className={cn(
                "text-small grid size-9 cursor-pointer place-items-center rounded-full font-medium transition-colors duration-150 max-md:size-11",
                "enabled:hover:bg-(--ghost-hover) disabled:cursor-default disabled:opacity-35",
                day === today && "ring-foreground ring-2 ring-inset",
                day === value &&
                  "bg-primary text-primary-foreground enabled:hover:bg-(--action-hover)",
              )}
            >
              {Number(day.slice(8))}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
