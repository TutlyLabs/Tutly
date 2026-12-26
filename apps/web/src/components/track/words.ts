import {
  clockWords,
  dayWords,
  instantOf,
  minuteWords,
} from "@/components/plan/words";
import type { Forecast, Tracked } from "@/lib/planner/trackers";
import { goalOf } from "@/lib/planner/trackers";
import type { Tracker } from "@/lib/planner/types";
import { dayMonthWords } from "@/lib/when";
import type { DayKey } from "@tutly/utils/engagement";

export { clockWords, dayWords };

const NUMBERS =
  "No One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve".split(
    " ",
  );

/** "problems" is one "problem", "queries" one "query". */
export const singular = (unit: string) =>
  unit.endsWith("ies")
    ? `${unit.slice(0, -3)}y`
    : /(?:ss|sh|ch|x)es$/.test(unit)
      ? unit.slice(0, -2)
      : unit.replace(/s$/, "");

/** "1 problem", "20 min", "38 topics". */
export function countWords(count: number, unit: string): string {
  if (unit === "minutes") return minuteWords(count);
  return `${count} ${count === 1 ? singular(unit) : unit}`.trim();
}

/** "2 a day", "20 minutes a day", "Every day". */
export function paceWords({ kind, perDay, unit }: Tracker): string | null {
  if (kind === "DAILY") return "Every day";
  if (!perDay) return null;
  return kind === "LIST"
    ? `${perDay} a day`
    : `${perDay} ${perDay === 1 ? singular(unit) : unit} a day`;
}

/** "Two problems a day", as a row of the daily list. */
export function goalTitle({ kind, title, perDay, unit }: Tracker): string {
  if (kind !== "LIST" || !perDay) return title;
  const number = NUMBERS[perDay] ?? String(perDay);
  return `${number} ${perDay === 1 ? singular(unit) : unit} a day`;
}

/** "150 problems in 12 parts". */
export function sizeWords({ items, unit }: Pick<Tracker, "items" | "unit">) {
  const groups = new Set(items.map(({ group }) => group)).size;
  const size = countWords(items.length, unit || "items");
  return groups > 1 ? `${size} in ${groups} parts` : size;
}

const inDays = (day: DayKey) => dayMonthWords(instantOf(day));

/** The date and what it rests on. It never says that somebody is behind. */
export function forecastWords(
  { left, day, perWeek, exam }: Forecast,
  { perDay, untilName }: Tracker,
): { title: string; text: string } {
  if (exam) {
    const name = untilName ? `the ${untilName}` : inDays(exam.day);
    return {
      title: `${exam.perDay} a day until ${name}`,
      text: `${left} ${left === 1 ? "is" : "are"} left, and ${exam.days} ${exam.days === 1 ? "day" : "days"} until ${inDays(exam.day)}`,
    };
  }
  if (!day)
    return {
      title: `${left} ${left === 1 ? "is" : "are"} left`,
      text: "Choose how many a day, and here stands the date",
    };
  return {
    title: `Done on ${inDays(day)}`,
    text: perWeek
      ? `At ${perWeek} a week, as in the last weeks`
      : `At ${perDay} a day`,
  };
}

/** The second line in the list of trackers. */
export function rowFacts(tracked: Tracked, forecast: Forecast | null) {
  const { tracker } = tracked;
  const { until, untilName } = tracker;
  const end = forecast?.exam
    ? `${untilName ? untilName.charAt(0).toUpperCase() + untilName.slice(1) : "Until"}${untilName ? " on" : ""} ${inDays(until!)}`
    : forecast?.day && `Done on ${inDays(forecast.day)}`;
  return [paceWords(tracker), end].filter(Boolean);
}

/** What one press adds: "Add 1", "Add 20 min", "Tick". */
export function stepWords({ tracker, days }: Tracked, today: DayKey): string {
  if (tracker.kind === "DAILY") return "Tick";
  if (tracker.kind === "LIST") return "Add 1";
  return `Add ${tracker.unit === "minutes" ? minuteWords(stepOf({ tracker, days }, today)) : stepOf({ tracker, days }, today)}`;
}

/** What is left of the day, or the usual amount once it is done. */
export function stepOf(
  { tracker, days }: Pick<Tracked, "tracker" | "days">,
  today: DayKey,
): number {
  const goal = goalOf(tracker) ?? 1;
  const left = goal - (days.get(today) ?? 0);
  return left > 0 ? left : goal;
}
