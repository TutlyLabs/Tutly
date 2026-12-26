import { useEffect } from "react";
import { Check, Umbrella } from "lucide-react";

import { fullDate } from "@/lib/when";
import { useCelebration } from "@tutly/ui/celebrate";
import { cn } from "@tutly/utils";
import { dayKeyOf, startOfDay } from "@tutly/utils/engagement";

const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

export interface Day {
  day: string;
  isActive: boolean;
  /** A holiday, or a day before or after the course. */
  free?: "HOLIDAY" | "OUTSIDE" | null;
}

let shown = 0;
/** Where a week is on the page, its tick says that the day counts. */
export const isWeekShown = () => shown > 0;

/** Monday to Sunday: done, today, and the days around them. */
export function WeekDays({
  days,
  isGoalReached,
}: {
  days: readonly Day[];
  /** Leave it out where there is no goal. */
  isGoalReached?: boolean;
}) {
  useEffect(() => {
    shown += 1;
    return () => {
      shown -= 1;
    };
  }, []);
  const week = useCelebration<HTMLOListElement>("week", isGoalReached);
  const today = dayKeyOf(new Date());
  return (
    <ol ref={week} className="flex justify-between text-center">
      {days.map((day, index) => (
        <li key={day.day}>
          <span className="sr-only">
            {fullDate(startOfDay(day.day))}
            {day.isActive
              ? ", done"
              : day.free === "HOLIDAY"
                ? ", holiday"
                : ""}
          </span>
          <span aria-hidden>
            <span className="text-muted-foreground mb-1.25 block text-[0.78125rem]">
              {LETTERS[index]}
            </span>
            <Circle day={day} isToday={day.day === today} />
          </span>
        </li>
      ))}
    </ol>
  );
}

function Circle({ day, isToday }: { day: Day; isToday: boolean }) {
  const { isActive, free } = day;
  const circle = useCelebration<HTMLSpanElement>(
    "day",
    isToday ? isActive : undefined,
  );
  const isHoliday = free === "HOLIDAY" && !isActive;
  return (
    <span
      ref={circle}
      className={cn(
        "relative grid size-8.5 place-items-center rounded-full text-sm font-medium",
        isActive
          ? "text-background"
          : isToday && !isHoliday
            ? "ring-foreground font-semibold ring-2 ring-inset"
            : "text-muted-foreground",
        !isActive && !free && !isToday && "bg-track",
      )}
    >
      {isActive && (
        <span
          data-fill
          className="bg-foreground absolute inset-0 rounded-full"
        />
      )}
      <span className="relative">
        {isActive ? (
          <Check className="size-4" />
        ) : isHoliday ? (
          <Umbrella className="size-4.25" />
        ) : (
          Number(day.day.slice(8))
        )}
      </span>
    </span>
  );
}
