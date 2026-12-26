import type { DayKey } from "../engagement";
import {
  addDays,
  dayInMonth,
  daysBetween,
  weekdayOf,
  weekKeyOfDay,
} from "../engagement";

export interface Repeat {
  every: "day" | "week" | "month";
  /** 2 is every other day, week or month. */
  step: number;
  /** For weeks: Monday is 1, Sunday 7. */
  weekdays?: number[];
  /** For months. In a shorter month it is the last day. */
  monthDay?: number;
  /** The last day it may fall on. */
  until?: DayKey;
}

const WORKDAYS = [1, 2, 3, 4, 5];
const WEEKEND = [6, 7];

const isSame = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((value, index) => value === b[index]);

const monthsAfter = (day: DayKey, count: number, monthDay: number) => {
  const [year = 0, month = 1] = day.split("-").map(Number);
  const months = year * 12 + (month - 1) + count;
  return dayInMonth(Math.floor(months / 12), (months % 12) + 1, monthDay);
};

function daysFrom(repeat: Repeat, start: DayKey, after: DayKey): DayKey {
  if (repeat.every === "day") {
    const passed = Math.max(0, daysBetween(start, after));
    const count = Math.floor(passed / repeat.step) + 1;
    return addDays(start, count * repeat.step);
  }
  if (repeat.every === "week") {
    const weekdays = repeat.weekdays?.length
      ? repeat.weekdays
      : [weekdayOf(start)];
    const first = weekKeyOfDay(start);
    for (let day = addDays(after, 1); ; day = addDays(day, 1)) {
      const weeks = daysBetween(first, weekKeyOfDay(day)) / 7;
      if (weeks % repeat.step === 0 && weekdays.includes(weekdayOf(day)))
        return day;
    }
  }
  const monthDay = repeat.monthDay ?? Number(start.slice(8));
  for (let count = 0; ; count += repeat.step) {
    const day = monthsAfter(start, count, monthDay);
    if (day > after) return day;
  }
}

/** The next day of a series that contains `start`, later than both days. */
export function nextDay(
  repeat: Repeat,
  start: DayKey,
  after: DayKey,
): DayKey | null {
  const day = daysFrom(repeat, start, after > start ? after : start);
  return repeat.until && day > repeat.until ? null : day;
}

/** The first day of a new series, `from` itself when it fits. */
export function firstDay(repeat: Repeat, from: DayKey): DayKey {
  if (repeat.every === "day") return from;
  if (repeat.every === "week") {
    const weekdays = repeat.weekdays?.length
      ? repeat.weekdays
      : [weekdayOf(from)];
    let day = from;
    while (!weekdays.includes(weekdayOf(day))) day = addDays(day, 1);
    return day;
  }
  const monthDay = repeat.monthDay ?? Number(from.slice(8));
  const day = monthsAfter(from, 0, monthDay);
  return day >= from ? day : monthsAfter(from, 1, monthDay);
}

const NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const LONG_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

/** "Every Monday", "Every 2 weeks on Mon and Thu". */
export function repeatLabel({
  every,
  step,
  weekdays = [],
  monthDay,
}: Repeat): string {
  const unit = step === 1 ? `Every ${every}` : `Every ${step} ${every}s`;
  if (every === "month") return monthDay ? `${unit} on day ${monthDay}` : unit;
  if (every === "day" || weekdays.length === 0) return unit;
  if (step === 1 && weekdays.length === 7) return "Every day";
  if (step === 1 && isSame(weekdays, WORKDAYS)) return "Monday to Friday";
  if (step === 1 && isSame(weekdays, WEEKEND)) return "Every weekend";
  const [only] = weekdays;
  if (step === 1 && weekdays.length === 1 && only)
    return `Every ${LONG_NAMES[only - 1]}`;
  const names = weekdays.map((weekday) => NAMES[weekday - 1]);
  const list =
    names.length > 1
      ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
      : names[0];
  return step === 1 ? `Every ${list}` : `${unit} on ${list}`;
}
