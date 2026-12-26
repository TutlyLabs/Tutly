import type { RouterOutputs } from "@/trpc/react";
import { markWords, classHref } from "@/components/learn/ClassRow";
import { timeOfDay } from "@/lib/when";
import type { DayKey } from "@tutly/utils/engagement";
import {
  addDays,
  dayKeyOf,
  daysBetween,
  startOfDay,
  weekKeyOfDay,
} from "@tutly/utils/engagement";
import { classTitle, numberInTitle } from "@tutly/utils/titles";

export type ScheduleData = RouterOutputs["schedule"]["between"];
export type ScheduleItem = ScheduleData["items"][number];
export type ScheduledClass = Extract<ScheduleItem, { kind: "class" }>;
export type Holiday = Extract<ScheduleItem, { kind: "holiday" }>;

const MINUTE = 60_000;
/** The door is open a little before the class. */
const EARLY = 10 * MINUTE;
/** For a class whose end nobody entered. */
const USUAL_LENGTH = 120 * MINUTE;

/** "2026-12" */
export type MonthKey = string;

export const monthOf = (day: DayKey): MonthKey => day.slice(0, 7);

export function addMonths(month: MonthKey, count: number): MonthKey {
  const [year = 0, number = 1] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + count, 1))
    .toISOString()
    .slice(0, 7);
}

/** Whole weeks from Monday on, so also some days of the months beside it. */
export function daysOfMonth(month: MonthKey): DayKey[] {
  const first = weekKeyOfDay(`${month}-01`);
  const last = addDays(
    weekKeyOfDay(addDays(`${addMonths(month, 1)}-01`, -1)),
    7,
  );
  return Array.from({ length: daysBetween(first, last) }, (_, index) =>
    addDays(first, index),
  );
}

export const rangeOf = (days: readonly DayKey[]) => ({
  from: startOfDay(days[0] ?? dayKeyOf(new Date())),
  to: startOfDay(addDays(days[days.length - 1] ?? dayKeyOf(new Date()), 1)),
});

const lastDayOf = (item: ScheduleItem) =>
  dayKeyOf(item.kind === "holiday" ? item.end : item.start);

/** What stands on each of these days. A long holiday stands on many. */
export function onDays(
  items: readonly ScheduleItem[],
  days: readonly DayKey[],
) {
  const found = new Map<DayKey, ScheduleItem[]>(days.map((day) => [day, []]));
  for (const item of items) {
    const last = lastDayOf(item);
    for (let day = dayKeyOf(item.start); day <= last; day = addDays(day, 1)) {
      found.get(day)?.push(item);
    }
  }
  return found;
}

export const titleOf = (item: ScheduleItem) =>
  item.kind === "class" ? classTitle(item.title) : item.title;

export function hrefOf(item: ScheduleItem) {
  if (item.kind === "holiday") return null;
  return item.kind === "class"
    ? classHref(item.course.id, item.id)
    : `/assignments/detail?id=${item.id}`;
}

/** The two short lines in front of a row. */
export function timeWords(item: ScheduleItem): [string, string] | null {
  if (item.kind === "holiday") return ["All day", ""];
  if (item.kind === "due") return [timeOfDay(item.start), "Due"];
  if (item.recorded) return null;
  return [timeOfDay(item.start), item.end ? `to ${timeOfDay(item.end)}` : ""];
}

export function factsOf(item: ScheduleItem, showCourse: boolean) {
  if (item.kind === "holiday") {
    const isLong = dayKeyOf(item.start) !== dayKeyOf(item.end);
    return [
      item.note ?? "No classes",
      isLong && `Until ${shortDate(item.end)}`,
    ].filter((fact) => fact !== false);
  }
  const course = showCourse ? [item.course.title] : [];
  if (item.kind === "due") {
    const { status } = item;
    if (!status) return course;
    if (status.kind === "waiting") return [...course, "With your mentor"];
    if (status.kind === "marked") {
      return [...course, markWords(status.score, status.maxScore)];
    }
    return status.started ? [...course, "Started"] : course;
  }
  const isNamed = numberInTitle(item.title) === null;
  return [
    ...course,
    ...(isNamed && item.number ? [`Class ${item.number}`] : []),
    ...(item.recorded ? ["Recorded"] : []),
  ];
}

/** Whether the class runs now, or is about to. */
export function canJoin(item: ScheduleItem, now: Date) {
  if (item.kind !== "class" || item.recorded) return false;
  const start = item.start.getTime();
  const end = item.end?.getTime() ?? start + USUAL_LENGTH;
  return now.getTime() >= start - EARLY && now.getTime() <= end;
}

/** "25 December", "1 to 2 January", or "25 December to 1 January". */
export function daysWords({ start, end }: Pick<Holiday, "start" | "end">) {
  const [first, last] = [dayKeyOf(start), dayKeyOf(end)];
  if (first === last) return shortDate(start);
  const isOneMonth = monthOf(first) === monthOf(last);
  const from = isOneMonth ? Number(first.slice(8)) : shortDate(start);
  return `${from} to ${shortDate(end)}`;
}

const formatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "long",
});
const shortDate = (date: Date) => formatter.format(date);

const monthFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  month: "long",
  year: "numeric",
});
/** "December 2026" */
export const monthTitle = (month: MonthKey) =>
  monthFormatter.format(new Date(`${month}-01T00:00:00Z`));
