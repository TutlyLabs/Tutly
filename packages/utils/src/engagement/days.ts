/** India has one time zone and no clock changes, so the offset is constant. */
const INDIA_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

/** An India calendar day, "YYYY-MM-DD". Sorts and compares as plain text. */
export type DayKey = string;
/** The Monday that starts a week, as a `DayKey`. */
export type WeekKey = DayKey;

const toUtc = (day: DayKey) => Date.parse(`${day}T00:00:00.000Z`);
const fromUtc = (ms: number): DayKey => new Date(ms).toISOString().slice(0, 10);

export function isDayKey(value: string): value is DayKey {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = toUtc(value);
  return !Number.isNaN(ms) && fromUtc(ms) === value;
}

export function dayKeyOf(at: Date): DayKey {
  return fromUtc(at.getTime() + INDIA_OFFSET_MS);
}

/** Midnight in India at the start of `day`. */
export function startOfDay(day: DayKey): Date {
  return new Date(toUtc(day) - INDIA_OFFSET_MS);
}

export function addDays(day: DayKey, count: number): DayKey {
  return fromUtc(toUtc(day) + count * DAY_MS);
}

export function daysBetween(from: DayKey, to: DayKey): number {
  return (toUtc(to) - toUtc(from)) / DAY_MS;
}

export function weekKeyOfDay(day: DayKey): WeekKey {
  const sinceMonday = (new Date(toUtc(day)).getUTCDay() + 6) % 7;
  return addDays(day, -sinceMonday);
}

export function weekKeyOf(at: Date): WeekKey {
  return weekKeyOfDay(dayKeyOf(at));
}

/** Monday to Sunday. */
export function daysOfWeek(week: WeekKey): DayKey[] {
  return Array.from({ length: 7 }, (_, index) => addDays(week, index));
}

/** The first instant after the week, when it can be closed. */
export function endOfWeek(week: WeekKey): Date {
  return startOfDay(addDays(week, 7));
}

/** A recorded class has no start time; it counts for the day it was added. */
export function classDayOf(cls: {
  startTime: Date | null;
  createdAt: Date;
}): DayKey {
  return dayKeyOf(cls.startTime ?? cls.createdAt);
}
