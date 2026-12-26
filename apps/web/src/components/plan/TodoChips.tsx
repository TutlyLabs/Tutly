"use client";

import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { CalendarDays, Flag, Repeat, Target } from "lucide-react";

import { countsTime } from "@/lib/focus/task";
import { usePlan } from "@/lib/planner/PlannerProvider";
import { isEnded, trackedOf } from "@/lib/planner/trackers";
import { useNow } from "@/lib/planner/use-now";
import type { Entry } from "@/lib/planner/entries";
import type { Todo, TodoFields } from "@/lib/planner/types";
import { weekdayName } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@tutly/ui/popover";
import { cn } from "@tutly/utils";
import type { DayKey } from "@tutly/utils/engagement";
import { dayKeyOf, weekdayOf } from "@tutly/utils/engagement";
import type { Repeat as RepeatRule } from "@tutly/utils/planner";
import { repeatLabel } from "@tutly/utils/planner";

import { DayChoices } from "./DayChoices";
import { CHIP } from "./LineChips";
import { MonthGrid } from "./MonthGrid";
import { usePlanActions } from "./use-plan-actions";
import { clockWords, dayWords, dueWords, instantOf } from "./words";

function ChipPopover({
  icon: Icon,
  label,
  isSet,
  children,
}: {
  icon: LucideIcon;
  label: string;
  isSet: boolean;
  children: (close: () => void) => React.ReactNode;
}) {
  const [isOpen, setOpen] = useState(false);
  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <PopoverTrigger className={cn(CHIP, !isSet && "text-muted-foreground")}>
        <Icon aria-hidden />
        {label}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-76 p-1.5">
        {children(() => setOpen(false))}
      </PopoverContent>
    </Popover>
  );
}

/** A clock, and a way to have none. */
function TimeField({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (time: string | null) => void;
}) {
  return (
    <div className="border-line mt-1.5 flex h-12 items-center gap-2 border-t px-3 pt-1.5">
      <label className="flex flex-1 items-center gap-3">
        <span className="text-small font-[550]">Time</span>
        <input
          type="time"
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value || null)}
          className="text-small ml-auto rounded-md bg-transparent py-1"
        />
      </label>
      {value && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => onChange(null)}
        >
          No time
        </Button>
      )}
    </div>
  );
}

function repeatsFrom(day: DayKey): { name: string; rule: RepeatRule }[] {
  const weekday = weekdayOf(day);
  const date = Number(day.slice(8));
  return [
    { name: "Every day", rule: { every: "day", step: 1 } },
    {
      name: "Monday to Friday",
      rule: { every: "week", step: 1, weekdays: [1, 2, 3, 4, 5] },
    },
    {
      name: `Every ${weekdayName(instantOf(day))}`,
      rule: { every: "week", step: 1, weekdays: [weekday] },
    },
    {
      name: `Every month on day ${date}`,
      rule: { every: "month", step: 1, monthDay: date },
    },
  ];
}

/** Focus time of the todo is added to it. Nobody without one sees it. */
function TrackerChip({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (trackerId: string | null) => void;
}) {
  const { trackers, entries } = usePlan();
  const choices = trackedOf(trackers, entries).filter(
    (item) => countsTime(item) && (!isEnded(item) || item.tracker.id === value),
  );
  if (choices.length === 0) return null;
  const chosen = choices.find(({ tracker }) => tracker.id === value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(CHIP, !chosen && "text-muted-foreground")}
      >
        <Target aria-hidden />
        {chosen?.tracker.title ?? "Tracker"}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {choices.map(({ tracker: { id, title } }) => (
          <DropdownMenuItem key={id} onSelect={() => onChange(id)}>
            {title}
          </DropdownMenuItem>
        ))}
        {chosen && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onChange(null)}>
              No tracker
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Day, deadline and repeat of an own todo. */
export function TodoChips({
  entry,
  todo,
  onMoved,
}: {
  entry: Entry;
  todo: Todo;
  /** It went to another day, so it may no longer be on the page. */
  onMoved: () => void;
}) {
  const now = useNow();
  const { set, move } = usePlanActions();
  const today = dayKeyOf(now);
  const { day, time, due, repeat } = todo;
  const change = (fields: Partial<TodoFields>) => set(todo.id, fields);
  const [dueDay = null, dueTime = null] = due?.split("T") ?? [];
  const setDue = (nextDay: DayKey, nextTime: string | null) =>
    change({ due: nextTime ? `${nextDay}T${nextTime}` : nextDay });
  // What is left of other days belongs to today.
  const shownDay = day && day < today ? today : day;
  const dayLabel = shownDay ? dayWords(shownDay, now) : "Later";

  return (
    <>
      <ChipPopover
        icon={CalendarDays}
        label={time ? `${dayLabel}, ${clockWords(time)}` : dayLabel}
        isSet={day !== null}
      >
        {(close) => (
          <>
            <DayChoices
              value={shownDay}
              now={now}
              onChoose={(chosen) => {
                close();
                move([entry], chosen);
                onMoved();
              }}
            />
            {shownDay && (
              <TimeField
                value={time}
                onChange={(next) => change({ time: next, day: shownDay })}
              />
            )}
          </>
        )}
      </ChipPopover>

      <ChipPopover
        icon={Flag}
        label={due ? dueWords(due, now) : "Deadline"}
        isSet={due !== null}
      >
        {(close) => (
          <>
            <div className="p-2 pb-1">
              <MonthGrid
                value={dueDay}
                today={today}
                onChoose={(chosen) => setDue(chosen, dueTime)}
              />
            </div>
            {dueDay && (
              <>
                <TimeField
                  value={dueTime}
                  onChange={(next) => setDue(dueDay, next)}
                />
                <Button
                  variant="secondary"
                  className="mt-1.5 w-full"
                  onClick={() => {
                    change({ due: null });
                    close();
                  }}
                >
                  No deadline
                </Button>
              </>
            )}
          </>
        )}
      </ChipPopover>

      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(CHIP, !repeat && "text-muted-foreground")}
        >
          <Repeat aria-hidden />
          {repeat ? repeatLabel(repeat) : "Repeat"}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {repeatsFrom(shownDay ?? today).map(({ name, rule }) => (
            <DropdownMenuItem
              key={name}
              onSelect={() => change({ repeat: rule, day: shownDay ?? today })}
            >
              {name}
            </DropdownMenuItem>
          ))}
          {repeat && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => change({ repeat: null })}>
                Does not repeat
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <TrackerChip
        value={todo.trackerId}
        onChange={(trackerId) => change({ trackerId })}
      />
    </>
  );
}
