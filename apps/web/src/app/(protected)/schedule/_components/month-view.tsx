import {
  addDays,
  endOfMonth,
  getDate,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";

import { cn } from "@tutly/utils";

import { eventTone, type Event } from "./types";

interface MonthViewProps {
  selectedDate: Date;
  events: Event[];
  onEventClick: (event: Event) => void;
}

export function MonthView({
  selectedDate,
  events,
  onEventClick,
}: MonthViewProps) {
  const monthStart = startOfMonth(selectedDate);
  const monthEnd = endOfMonth(selectedDate);
  const startDate = startOfWeek(monthStart, { weekStartsOn: 0 });
  const today = new Date();

  const weeks = [];
  let currentDay = startDate;

  while (currentDay <= monthEnd) {
    const week = Array.from({ length: 7 }, () => {
      const day = currentDay;
      currentDay = addDays(currentDay, 1);
      return day;
    });
    weeks.push(week);
  }

  const getEventsForDay = (day: Date) => {
    return events.filter((event) => {
      const eventStart = new Date(event.startDate).setHours(0, 0, 0, 0);
      const eventEnd = new Date(event.endDate).setHours(23, 59, 59, 999);
      const currentDay = day.setHours(0, 0, 0, 0);
      return currentDay >= eventStart && currentDay <= eventEnd;
    });
  };

  const dayLabels = ["S", "M", "T", "W", "T", "F", "S"];
  const dayLabelsLong = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <div className="p-2 sm:p-4">
      <div className="grid grid-cols-7">
        {dayLabelsLong.map((dayName, i) => (
          <div
            key={dayName + i}
            className="text-muted-foreground h-8 text-center text-xs font-medium"
          >
            <span className="sm:hidden">{dayLabels[i]}</span>
            <span className="hidden sm:inline">{dayName}</span>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-lg border">
        {weeks.map((week, weekIndex) => (
          <div
            key={weekIndex}
            className="grid grid-cols-7 divide-x border-b last:border-b-0"
          >
            {week.map((day, dayIndex) => {
              const isToday = isSameDay(day, today);
              const isCurrentMonth = isSameMonth(day, selectedDate);
              const dayEvents = getEventsForDay(day);

              return (
                <div
                  key={dayIndex}
                  className={cn(
                    "flex min-h-20 min-w-0 flex-col items-start gap-1 overflow-hidden p-1 sm:min-h-28 sm:p-2",
                    isCurrentMonth ? "bg-card" : "bg-muted/50",
                    isToday && "bg-primary/5",
                  )}
                >
                  <div
                    aria-current={isToday ? "date" : undefined}
                    className={cn(
                      "grid size-6 place-items-center rounded-full text-xs tabular-nums sm:text-sm",
                      isToday
                        ? "ring-primary text-primary font-semibold ring-2"
                        : isCurrentMonth
                          ? "text-foreground"
                          : "text-muted-foreground",
                    )}
                  >
                    {getDate(day)}
                  </div>

                  <div className="flex w-full min-w-0 flex-col gap-0.5">
                    {dayEvents.slice(0, 2).map((event, index) => (
                      <button
                        key={index}
                        type="button"
                        className="w-full cursor-pointer overflow-hidden text-left"
                        onClick={() => onEventClick(event)}
                        title={event.name}
                      >
                        <span
                          className={cn(
                            "block w-full truncate rounded px-1 py-0.5 text-xs font-medium",
                            eventTone(event.type),
                          )}
                        >
                          {event.type === "Holiday" ? event.type : event.name}
                        </span>
                      </button>
                    ))}
                    {dayEvents.length > 2 && (
                      <span className="text-muted-foreground px-1 text-xs tabular-nums">
                        +{dayEvents.length - 2}
                        <span className="hidden sm:inline"> more</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
