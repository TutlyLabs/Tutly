import Link from "next/link";

import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { cn } from "@tutly/utils";
import type { DayKey } from "@tutly/utils/engagement";

import type { DaysOf } from "./MonthCard";
import type { MonthKey, ScheduleItem } from "./items";
import { daysOfMonth, hrefOf, monthOf, titleOf } from "./items";
import { dayLabel, WEEKDAYS } from "./MonthCard";

const SHOWN = 3;

/** A whole month with the names of its things. Too wide for a phone. */
export function MonthGrid({
  month,
  today,
  byDay,
  onDay,
}: {
  month: MonthKey;
  today: DayKey;
  byDay: DaysOf;
  onDay: (day: DayKey) => void;
}) {
  return (
    <ol className="mt-5 grid grid-cols-7">
      {WEEKDAYS.map((name) => (
        <li
          key={name}
          aria-hidden
          className="text-muted-foreground truncate px-2 pb-2 text-[0.8125rem] nth-[7n+1]:pl-0"
        >
          {name}
        </li>
      ))}
      {daysOfMonth(month).map((day) => {
        const items = byDay.get(day) ?? [];
        const shown = items.length > SHOWN ? items.slice(0, SHOWN - 1) : items;
        const hidden = items.length - shown.length;
        return (
          <li
            key={day}
            className="border-line min-h-31 min-w-0 border-t border-l p-2 nth-[7n+1]:border-l-0 nth-[7n+1]:pl-0"
          >
            <button
              type="button"
              onClick={() => onDay(day)}
              aria-label={dayLabel(day, items.length)}
              aria-current={day === today ? "date" : undefined}
              className={cn(
                "hover:bg-soft -ml-1 grid size-7 cursor-pointer place-items-center rounded-full text-sm font-[550] transition-colors duration-150",
                monthOf(day) !== month && "text-muted-foreground font-normal",
                day === today && "bg-primary! text-primary-foreground ml-0",
              )}
            >
              {Number(day.slice(8))}
            </button>
            {shown.map((item) => (
              <Chip key={`${item.kind} ${item.id}`} item={item} />
            ))}
            {hidden > 0 && (
              <button
                type="button"
                onClick={() => onDay(day)}
                className="text-muted-foreground hover:text-foreground mt-1 cursor-pointer px-1.75 text-[0.8125rem] font-medium"
              >
                {hidden} more
              </button>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Chip({ item }: { item: ScheduleItem }) {
  const title = titleOf(item);
  const href = hrefOf(item);
  if (item.kind === "holiday" || !href) {
    return (
      <p className="text-muted-foreground mt-1 truncate px-0.5 text-[0.8125rem] leading-7 font-medium">
        {title}
      </p>
    );
  }
  return (
    <Link
      href={href}
      title={title}
      className={cn(
        "mt-1 flex h-7 min-w-0 items-center gap-1.5 rounded-lg px-1.75 text-[0.8125rem] font-medium transition-colors duration-150",
        item.kind === "due"
          ? "border-line hover:bg-soft border"
          : "bg-soft hover:bg-(--quiet-hover)",
      )}
    >
      <SubjectLogo
        course={item.course.title}
        size={18}
        className="dark:text-foreground bg-transparent max-lg:hidden"
      />
      <span className="truncate">
        {item.kind === "due" && <span className="sr-only">Due: </span>}
        {title}
      </span>
    </Link>
  );
}
