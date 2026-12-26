import { instantOf, minuteWords } from "@/components/plan/words";
import { dayMonthWords } from "@/lib/when";
import type { DayKey } from "@tutly/utils/engagement";
import { addDays } from "@tutly/utils/engagement";

const DAYS = 7;

/** The day the last class is watched, at so many a week from now on. */
export const endOfCourse = (left: number, perWeek: number, today: DayKey) =>
  addDays(today, Math.ceil((left * DAYS) / perWeek));

export const dateWords = (day: DayKey) => dayMonthWords(instantOf(day));

/** "11 min", "8 h 47 min". A few seconds are a minute. */
export const lengthWords = (seconds: number) =>
  minuteWords(Math.max(1, Math.round(seconds / 60)));

/** "12:40", "1:02:05". */
export function secondWords(seconds: number): string {
  const [h, m, s] = [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    Math.floor(seconds) % 60,
  ];
  const end = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${end}` : `${m}:${end}`;
}

export const classesWords = (count: number) =>
  `${count} ${count === 1 ? "class" : "classes"}`;

/** Together, or `null` while one of them was never played. */
export function lengthOf(
  classes: readonly { lengthSec: number | null }[],
): number | null {
  let sum = 0;
  for (const { lengthSec } of classes) {
    if (lengthSec === null) return null;
    sum += lengthSec;
  }
  return sum;
}
