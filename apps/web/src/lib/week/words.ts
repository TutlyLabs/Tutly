import { instantOf, minuteWords } from "@/components/plan/words";
import { dayMonthWords } from "@/lib/when";
import type { DayKey } from "@tutly/utils/engagement";
import { addDays } from "@tutly/utils/engagement";

import type { Tracked } from "../planner/trackers";
import type { Thing } from "./things";

/** "14 to 20 December", "28 December to 3 January". */
export function weekWords(monday: DayKey): string {
  const [first, last] = [monday, addDays(monday, 6)].map((day) =>
    dayMonthWords(instantOf(day)),
  ) as [string, string];
  const isOneMonth = first.split(" ")[1] === last.split(" ")[1];
  return `${isOneMonth ? first.split(" ")[0] : first} to ${last}`;
}

/** "11 hours of focus". Under two hours it says the minutes too. */
export function focusWords(minutes: number): string {
  if (minutes < 120) return `${minuteWords(minutes)} of focus`;
  return `${Math.floor(minutes / 60)} hours of focus`;
}

/** What a friend can do. */
export function askOf(thing: Thing, tracked: Tracked | undefined): string {
  if (!tracked) return "";
  if (tracked.tracker.kind !== "LIST") return "Do it with me";
  return tracked.tracker.unit === "problems"
    ? "Do the same sheet"
    : "Take the same list";
}

/** "Linked lists, 2 steps and 3 classes", for the row on Today. */
export function listWords(things: readonly Thing[]): string {
  const names = things
    .slice(0, 3)
    .map(({ title }) => title.split(/:\s/)[0] ?? title);
  if (names.length < 2) return `${names.join("")}.`;
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}.`;
}
