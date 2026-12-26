import type { DayKey } from "@tutly/utils/engagement";
import { capital, dayName, fullDate, timeOfDay } from "@/lib/when";
import { dayKeyOf } from "@tutly/utils/engagement";

/** India time, whatever the zone of the device. */
export const instantOf = (day: DayKey, time = "12:00") =>
  new Date(`${day}T${time}:00+05:30`);

/** "5:00 pm" for "17:00". */
export const clockWords = (time: string) =>
  timeOfDay(instantOf("2026-01-01", time));

/** "Today", "Monday" within a week, "4 January" after that. */
export const dayWords = (day: DayKey, now: Date) =>
  capital(dayName(instantOf(day), now));

/** "Saturday, 26 December". */
export const dateWords = (day: DayKey) => fullDate(instantOf(day));

export const minuteWords = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
};

/** "Due Monday, 10:00 am" for "2026-12-28T10:00". */
export function dueWords(due: string, now: Date): string {
  const [day = "", time] = due.split("T");
  const isOver = time ? instantOf(day, time) < now : day < dayKeyOf(now);
  const name = dayName(instantOf(day), now);
  const when = time ? `${name}, ${clockWords(time)}` : name;
  return `${isOver ? "Was due" : "Due"} ${when}`;
}

/** What the line will become: "Saturday, 26 December, 11:00 am". */
export function momentWords(
  {
    day,
    time,
    due,
  }: { day: DayKey | null; time: string | null; due: string | null },
  now: Date,
): string {
  if (due) return dueWords(due, now);
  if (!day) return "Later, no day yet";
  const today = dayKeyOf(now);
  const date = day === today ? "Today" : dateWords(day);
  return time ? `${date}, ${clockWords(time)}` : date;
}
