import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { dateWords, instantOf } from "@/components/plan/words";
import type { Tracked } from "@/lib/planner/trackers";
import { goalOf } from "@/lib/planner/trackers";
import { cn } from "@tutly/utils";
import type { DayKey } from "@tutly/utils/engagement";
import { addDays, dayInMonth, weekdayOf } from "@tutly/utils/engagement";

import { countWords } from "./words";

/** A larger square is more of it. Nothing stands for nothing, and never red. */
export function sideOf({ tracker, days }: Tracked, day: DayKey): number {
  const amount = days.get(day) ?? 0;
  if (amount === 0) return 0;
  if (tracker.kind === "DAILY") return 100;
  const most = (goalOf(tracker) ?? 1) * 2;
  return Math.round(28 + 48 * Math.min(1, amount / most));
}

const Fill = ({ side }: { side: number }) =>
  side > 0 && (
    <span
      className="bg-foreground rounded-[24%]"
      style={{ width: `${side}%`, height: `${side}%` }}
    />
  );

/** The last seven days, today at the end. */
export const SevenDays = ({
  tracked,
  today,
}: {
  tracked: Tracked;
  today: DayKey;
}) => (
  <span aria-hidden className="flex gap-1.25">
    {Array.from({ length: 7 }, (_, index) => addDays(today, index - 6)).map(
      (day) => (
        <span
          key={day}
          className="bg-track grid size-5.25 place-items-center rounded-[0.3125rem]"
        >
          <Fill side={sideOf(tracked, day)} />
        </span>
      ),
    )}
  </span>
);

const monthName = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  timeZone: "Asia/Kolkata",
});
export const monthWords = (month: DayKey) => monthName.format(instantOf(month));

export const firstOf = (day: DayKey) => `${day.slice(0, 7)}-01`;
export const lastOf = (day: DayKey) =>
  dayInMonth(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 31);
export const monthBefore = (month: DayKey) => firstOf(addDays(month, -1));
const monthAfter = (month: DayKey) => addDays(lastOf(month), 1);

const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
const ARROW =
  "text-muted-foreground enabled:hover:text-foreground relative grid size-7 cursor-pointer place-items-center rounded-full after:absolute after:-inset-2 disabled:cursor-default disabled:opacity-30 [&_svg]:size-4.5";

/** One month, a square for each day. With `onToggle` a day can be changed. */
export function MonthSquares({
  tracked,
  month,
  today,
  aside,
  hasCount,
  onToggle,
}: {
  tracked: Tracked;
  /** Its first day. */
  month: DayKey;
  today: DayKey;
  aside?: React.ReactNode;
  /** "18 days in December" below the squares. */
  hasCount?: boolean;
  onToggle?: (day: DayKey) => void;
}) {
  const last = lastOf(month);
  const days: DayKey[] = [];
  for (let day = month; day <= last; day = addDays(day, 1)) days.push(day);
  const activeDays = days.filter((day) => tracked.days.has(day)).length;
  return (
    <div>
      <div className="mb-2.5 flex h-7 items-center justify-between">
        <h3 className="font-semibold tracking-[-0.015em]">
          {monthWords(month)}
        </h3>
        {aside}
      </div>
      <ol className="grid grid-cols-7 gap-1.25">
        {LETTERS.map((letter, index) => (
          <li
            key={index}
            aria-hidden
            className="text-muted-foreground text-center text-[0.78125rem]"
          >
            {letter}
          </li>
        ))}
        {days.map((day, index) => {
          const amount = tracked.days.get(day) ?? 0;
          const { kind, unit } = tracked.tracker;
          const said =
            kind === "DAILY" ? "done" : countWords(amount, unit || "items");
          const label = `${dateWords(day)}${amount > 0 ? `, ${said}` : ""}`;
          const className = cn(
            "grid aspect-square w-full place-items-center rounded-lg",
            day > today ? "ring-track ring-[1.5px] ring-inset" : "bg-track",
            day === today && "ring-foreground ring-2",
          );
          const fill = <Fill side={sideOf(tracked, day)} />;
          return (
            <li
              key={day}
              style={index === 0 ? { gridColumn: weekdayOf(day) } : undefined}
            >
              {onToggle && day <= today ? (
                <button
                  type="button"
                  aria-label={label}
                  aria-pressed={amount > 0}
                  onClick={() => onToggle(day)}
                  className={cn(className, "cursor-pointer")}
                >
                  {fill}
                </button>
              ) : (
                <span className={className}>
                  <span className="sr-only">{label}</span>
                  {fill}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {hasCount && activeDays > 0 && (
        <p className="text-muted-foreground text-small mt-2.5">
          {countWords(activeDays, "days")} in {monthWords(month)}
        </p>
      )}
    </div>
  );
}

/** A month with a way to the ones before. */
export function MonthPager(
  props: Omit<React.ComponentProps<typeof MonthSquares>, "month" | "aside">,
) {
  const { today } = props;
  const [month, setMonth] = useState(() => firstOf(today));
  return (
    <MonthSquares
      {...props}
      month={month}
      aside={
        <span className="flex gap-2">
          <button
            type="button"
            aria-label="Earlier month"
            onClick={() => setMonth(monthBefore(month))}
            className={ARROW}
          >
            <ChevronLeft />
          </button>
          <button
            type="button"
            aria-label="Later month"
            disabled={monthAfter(month) > today}
            onClick={() => setMonth(monthAfter(month))}
            className={ARROW}
          >
            <ChevronRight />
          </button>
        </span>
      }
    />
  );
}
