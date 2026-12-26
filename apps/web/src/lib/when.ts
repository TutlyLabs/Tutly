const ZONE = "Asia/Kolkata";
const DAY = 24 * 60 * 60 * 1000;

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONE,
    ...options,
  });
  return (date: Date) => formatter.format(date);
};

const weekday = format({ weekday: "long" });
const dayMonth = format({ day: "numeric", month: "long" });
const dayMonthYear = format({ day: "numeric", month: "long", year: "numeric" });
const year = format({ year: "numeric" });
const month = format({ month: "long" });
const dayOfMonth = format({ day: "numeric" });

/** "Tuesday, 15 December" */
export const fullDate = (date: Date) => `${weekday(date)}, ${dayMonth(date)}`;
const clock = format({ hour: "numeric", minute: "2-digit", hour12: true });

/** Whole calendar days in India between two moments. */
function daysBetween(from: Date, to: Date) {
  const midnight = (date: Date) => {
    const shifted = date.getTime() + 5.5 * 60 * 60 * 1000;
    return Math.floor(shifted / DAY);
  };
  return midnight(to) - midnight(from);
}

/** "today", "Tuesday" within a week, otherwise "10 December". */
export function dayName(date: Date, now = new Date()) {
  const days = daysBetween(now, date);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  if (Math.abs(days) < 7) return weekday(date);
  return year(date) === year(now) ? dayMonth(date) : dayMonthYear(date);
}

/** "25 December", "14 to 16 January", "30 December to 2 January 2027" */
export function daySpan(first: Date, last: Date, now = new Date()) {
  const end = year(last) === year(now) ? dayMonth(last) : dayMonthYear(last);
  if (daysBetween(first, last) <= 0) return end;
  const isSameMonth =
    month(first) === month(last) && year(first) === year(last);
  return `${isSameMonth ? dayOfMonth(first) : dayMonth(first)} to ${end}`;
}

/** "24", "today", "Thursday", or "19", "Saturday", "December". */
export function dayParts(date: Date, now = new Date()) {
  const near = daysBetween(now, date);
  const isNear = Math.abs(near) <= 1;
  return {
    number: dayOfMonth(date),
    name: isNear ? dayName(date, now) : weekday(date),
    detail: isNear ? weekday(date) : month(date),
    isToday: near === 0,
  };
}

/** "on 13 December", "on Tuesday", but "yesterday". */
export function onDay(date: Date, now = new Date()) {
  const day = dayName(date, now);
  return /^(today|tomorrow|yesterday)$/.test(day) ? day : `on ${day}`;
}

/** "6:00 pm" */
export const timeOfDay = (date: Date) => clock(date).toLowerCase();

export const capital = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

export interface Due {
  day: string;
  detail: string;
  /** Within a day, or already missed. */
  urgent: boolean;
}

export function dueWords(due: Date, now = new Date()): Due {
  const left = due.getTime() - now.getTime();
  if (left >= 0) {
    return {
      day: capital(dayName(due, now)),
      detail: timeOfDay(due),
      urgent: left < DAY,
    };
  }
  const late = -daysBetween(now, due);
  return {
    day: `Was due ${dayName(due, now)}`,
    detail:
      late === 0
        ? `at ${timeOfDay(due)}`
        : `${late} ${late === 1 ? "day" : "days"} late`,
    urgent: true,
  };
}

/** "Due today", "Due Tuesday", "Was due yesterday" */
export const dueDay = (due: Date, now = new Date()) =>
  `${due < now ? "Was due" : "Due"} ${dayName(due, now)}`;
