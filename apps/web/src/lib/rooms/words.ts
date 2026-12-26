import { minuteWords } from "@/components/plan/words";
import { capital, dayName, timeOfDay } from "@/lib/when";

const MINUTE_MS = 60_000;

/** Minutes since midnight in India, which has no summer time. */
const minuteOfDay = (at: Date) =>
  (Math.floor(at.getTime() / MINUTE_MS) + 330) % (24 * 60);

/** "Tonight, 8:00 pm", "Tomorrow, 10:00 am", "Sunday, 10:00 am". */
export function meetWords(at: Date, now: Date): string {
  const day = dayName(at, now);
  const isTonight = day === "today" && minuteOfDay(at) >= 17 * 60;
  return `${isTonight ? "Tonight" : capital(day)}, ${timeOfDay(at)}`;
}

/** "in 12 minutes", and later only the day. */
export function untilWords(at: Date, now: Date): string {
  const minutes = Math.ceil((at.getTime() - now.getTime()) / MINUTE_MS);
  if (minutes <= 0) return "now";
  if (minutes === 1) return "in 1 minute";
  return minutes <= 90 ? `in ${minutes} minutes` : dayName(at, now);
}

/** "18 of 30 hours", and the first hour in minutes. */
export const togetherWords = (minutes: number, goalHours: number) =>
  minutes >= 60
    ? `${Math.floor(minutes / 60)} of ${goalHours} hours`
    : `${minuteWords(minutes)} of ${goalHours} hours`;

/** "Kabir and Sana are here". */
export function hereWords(names: readonly string[]): string {
  const [first, second] = names;
  if (!first) return "Nobody is here now";
  if (!second) return `${first} is here`;
  return names.length === 2
    ? `${first} and ${second} are here`
    : `${first} and ${names.length - 1} others are here`;
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

/** The next evening hour that most people would choose. */
export function usualTime(now: Date): Date {
  const minute = minuteOfDay(now);
  const midnight = Math.floor(now.getTime() / MINUTE_MS) - minute;
  const at = (hour: number) => new Date((midnight + hour * 60) * MINUTE_MS);
  if (minute < 19.5 * 60) return at(20);
  if (minute < 22 * 60) return at(Math.floor(minute / 60) + 1);
  return at(24 + 20);
}
