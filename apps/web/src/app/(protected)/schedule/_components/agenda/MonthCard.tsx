import { ChevronLeft, ChevronRight } from "lucide-react";

import { fullDate } from "@/lib/when";
import { Panel } from "@tutly/ui/panel";
import { cn } from "@tutly/utils";
import type { DayKey } from "@tutly/utils/engagement";
import { startOfDay } from "@tutly/utils/engagement";

import type { MonthKey, ScheduleItem } from "./items";
import { addMonths, daysOfMonth, monthOf, monthTitle } from "./items";

export const WEEKDAYS = [
  ...["Monday", "Tuesday", "Wednesday", "Thursday"],
  ...["Friday", "Saturday", "Sunday"],
];
const DOTS = 3;

export type DaysOf = Map<DayKey, ScheduleItem[]>;

/** "Thursday, 17 December: 2 things", for those who cannot see the dots. */
export function dayLabel(day: DayKey, count: number) {
  const name = fullDate(startOfDay(day));
  if (count === 0) return name;
  return `${name}: ${count} ${count === 1 ? "thing" : "things"}`;
}

export function Dots({ count }: { count: number }) {
  return (
    <span className="flex h-1 justify-center gap-0.75" aria-hidden>
      {Array.from({ length: Math.min(count, DOTS) }, (_, index) => (
        <span key={index} className="bg-foreground size-1 rounded-full" />
      ))}
    </span>
  );
}

const isFree = (items: ScheduleItem[]) =>
  items.some(({ kind }) => kind === "holiday");
const countOf = (items: ScheduleItem[]) =>
  items.filter(({ kind }) => kind !== "holiday").length;

export function MonthButtons({
  month,
  onMonth,
  children,
}: {
  month: MonthKey;
  onMonth: (month: MonthKey) => void;
  children?: React.ReactNode;
}) {
  const step = (by: -1 | 1) => (
    <button
      type="button"
      onClick={() => onMonth(addMonths(month, by))}
      aria-label={monthTitle(addMonths(month, by))}
      className="relative grid size-8 cursor-pointer place-items-center rounded-full transition-colors duration-150 after:absolute after:-inset-1.5 hover:bg-(--quiet-hover)"
    >
      {by < 0 ? (
        <ChevronLeft className="size-4.5" aria-hidden />
      ) : (
        <ChevronRight className="size-4.5" aria-hidden />
      )}
    </button>
  );
  return (
    <div className="flex items-center gap-2">
      {step(-1)}
      {children}
      {step(1)}
    </div>
  );
}

export function MonthCard({
  month,
  today,
  selected,
  byDay,
  onMonth,
  onDay,
}: {
  month: MonthKey;
  today: DayKey;
  selected: DayKey | null;
  byDay: DaysOf;
  onMonth: (month: MonthKey) => void;
  onDay: (day: DayKey) => void;
}) {
  return (
    <Panel>
      <div className="-mr-1.5 mb-2 flex items-center justify-between">
        <h2
          aria-live="polite"
          className="text-base font-semibold tracking-[-0.015em]"
        >
          {monthTitle(month)}
        </h2>
        <MonthButtons month={month} onMonth={onMonth} />
      </div>
      <ol className="grid grid-cols-7 text-center text-[0.84375rem]">
        {WEEKDAYS.map((name) => (
          <li
            key={name}
            aria-hidden
            className="text-muted-foreground h-6.5 text-[0.78125rem]"
          >
            {name.charAt(0)}
          </li>
        ))}
        {daysOfMonth(month).map((day) => {
          const items = byDay.get(day) ?? [];
          const isOut = monthOf(day) !== month;
          return (
            <li key={day}>
              <button
                type="button"
                onClick={() => onDay(day)}
                aria-label={dayLabel(day, items.length)}
                aria-pressed={day === selected}
                aria-current={day === today ? "date" : undefined}
                className="group flex h-10 w-full cursor-pointer flex-col items-center gap-0.5 rounded-lg"
              >
                <span
                  className={cn(
                    "grid size-7 place-items-center rounded-full font-medium transition-colors duration-150 group-hover:bg-(--quiet-hover)",
                    isOut && "text-muted-foreground font-normal",
                    isFree(items) && "text-muted-foreground line-through",
                    day === today &&
                      "bg-primary! text-primary-foreground no-underline",
                    day === selected &&
                      "ring-foreground ring-offset-panel ring-[1.5px] ring-offset-2",
                  )}
                >
                  {Number(day.slice(8))}
                </span>
                <Dots count={isOut ? 0 : countOf(items)} />
              </button>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
