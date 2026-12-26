import type { RouterOutputs } from "@/trpc/react";
import { fullDate } from "@/lib/when";
import { startOfDay } from "@tutly/utils/engagement";

export type Streak = RouterOutputs["engagement"]["streak"];
type Week = Streak["week"];

const NUMBERS = ["No", "One", "Two", "Three", "Four", "Five"];
const inWords = (n: number) => NUMBERS[n] ?? String(n);

/** Active days, not days in a row. The panel says so. */
export const daysText = (count: number) =>
  `${count} ${count === 1 ? "day" : "days"}`;

/** Says what the number counts, because it can include an empty day. */
export function streakLabel({
  run,
  runWeeks,
}: Pick<Streak, "run" | "runWeeks">): string {
  if (run === 0) return "Your week";
  const days = `${run} active ${run === 1 ? "day" : "days"}`;
  return runWeeks > 1 ? `${days}, ${runWeeks} weeks without a gap` : days;
}

const weekdayOf = (day: string) => fullDate(startOfDay(day)).split(",")[0]!;

function holidayText(days: Week["days"], pace: number, target: number) {
  const holidays = days.filter((day) => day.protectedBy === "HOLIDAY");
  const less = pace - target;
  if (holidays.length === 0 || less <= 0) return null;
  const which =
    holidays.length === 1
      ? `${weekdayOf(holidays[0]!.day)} is a holiday`
      : `${inWords(holidays.length)} days are holidays`;
  return `${which}, so you need ${inWords(less).toLowerCase()} ${less === 1 ? "day" : "days"} less.`;
}

/** How a day gets its tick. A "test" means an exam to whoever does not code. */
export const howToTick = (codes: boolean, hasCourse = true) =>
  // Without a course there is nothing to hand in.
  !hasCourse
    ? "Ten minutes with the focus timer, and the day gets a tick."
    : `${codes ? "Run a test" : "Write notes"} or hand something in, and the day gets a tick.`;

/**
 * What is there and what comes next, never what could be lost. `fact` stands in
 * front, a little stronger.
 */
export function weekLine(
  { pace, bestRun, week }: Pick<Streak, "pace" | "bestRun" | "week">,
  today: string,
  /** What stands below the line, and what the student learns. */
  { hasEasyThing, codes }: { hasEasyThing: boolean; codes: boolean },
): { fact: string | null; next: string } {
  const { target, activeDays: done, days, hasClasses } = week;
  if (target === 0)
    return { fact: "No goal this week.", next: "Every day is extra." };
  if (done >= target)
    return { fact: "This week is done.", next: "Every other day is extra." };
  if (bestRun === 0) {
    return {
      fact: null,
      next: hasEasyThing
        ? "Start with this and today gets its first tick."
        : howToTick(codes),
    };
  }
  const fact = `${done} of ${target} days.`;
  if (!hasClasses)
    return {
      fact,
      next: "There is no class this week, so every day is extra.",
    };
  const holiday = holidayText(days, pace, target);
  if (holiday) return { fact, next: holiday };
  const missing = target - done;
  const left = days.filter(
    (day) => day.day >= today && !day.isActive && day.protectedBy === null,
  ).length;
  // No promise that cannot be kept, and no warning either.
  if (left < missing) return { fact, next: "Every day you learn counts." };
  return { fact, next: `${inWords(missing)} more and this week is done.` };
}

export const dayCountsText = ({ run }: Pick<Streak, "run">) =>
  `Today counts. ${daysText(run)}.`;
