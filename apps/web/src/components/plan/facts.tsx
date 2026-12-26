import type React from "react";
import { Repeat } from "lucide-react";

import { classHref } from "@/components/learn/ClassRow";
import type { Entry } from "@/lib/planner/entries";
import type { Tracked } from "@/lib/planner/trackers";
import { goalOf } from "@/lib/planner/trackers";
import type { WorkItem } from "@/lib/planner/types";
import { capital, dayName } from "@/lib/when";
import { goalTitle } from "@/components/track/words";
import { dayKeyOf } from "@tutly/utils/engagement";
import { repeatLabel } from "@tutly/utils/planner";
import { classTitle, numberInTitle } from "@tutly/utils/titles";

import { dueWords, minuteWords } from "./words";

const JOIN_BEFORE_MS = 10 * 60_000;

export const titleOf = ({ work, todo, tracked }: Entry): string => {
  if (tracked) return goalTitle(tracked.tracker);
  if (!work) return todo?.title ?? "";
  return work.kind === "ASSIGNMENT" ? work.title : classTitle(work.title);
};

export const hrefOf = (work: WorkItem) =>
  work.kind === "ASSIGNMENT"
    ? `/assignments/detail?id=${work.id}`
    : classHref(work.course.id, work.id);

export function isJoinable({ kind, heldAt, endsAt }: WorkItem, now: Date) {
  if (kind !== "LIVE" || !heldAt || !endsAt) return false;
  return heldAt.getTime() - now.getTime() < JOIN_BEFORE_MS && now < endsAt;
}

/** The word on the button of course work. */
export function actionOf(work: WorkItem, now: Date): string | null {
  if (work.kind === "LIVE") return isJoinable(work, now) ? "Join" : null;
  if (work.hasStarted) return "Continue";
  return work.kind === "WATCH" ? "Watch" : "Start";
}

export const stepsDone = ({ steps }: Entry) =>
  steps.filter(({ doneAt }) => doneAt).length;

function workFacts(work: WorkItem, now: Date, showCourse: boolean) {
  const { kind, classNumber, title, heldAt, tests, due, course } = work;
  // Its number stands in front of the row.
  if (work.isOwn) return [`${course.title}, your own course`];
  const ownNumber = kind === "ASSIGNMENT" ? null : numberInTitle(title);
  return [
    classNumber !== null && ownNumber === null && `Class ${classNumber}`,
    kind === "WATCH" && heldAt && capital(dayName(heldAt, now)),
    kind === "LIVE" && isJoinable(work, now) && heldAt! <= now && "Live now",
    due && dueWords(due, now),
    tests && `${tests.passed} of ${tests.total} tests pass`,
    (showCourse || kind === "LIVE") && course.title,
  ];
}

function trackerFacts(
  { tracker, days }: Tracked,
  { isAhead }: Entry,
  now: Date,
  short: boolean,
) {
  const { kind, title, unit } = tracker;
  const goal = goalOf(tracker) ?? 1;
  const amount = isAhead ? 0 : (days.get(dayKeyOf(now)) ?? 0);
  const count = kind !== "DAILY" && !isAhead && `${amount} of ${goal}`;
  if (short) return [count].filter(Boolean);
  return [
    count && (kind === "AMOUNT" ? `${count} ${unit}` : count),
    kind === "LIST" ? title : kind === "DAILY" && "Every day",
  ].filter(Boolean);
}

/** How much of the day is done, 0 to 1, for the ring. */
export function shareOf({ tracked, steps }: Entry, now: Date): number {
  if (tracked) {
    const amount = tracked.days.get(dayKeyOf(now)) ?? 0;
    return amount / (goalOf(tracked.tracker) ?? 1);
  }
  if (steps.length === 0) return 0;
  return steps.filter(({ doneAt }) => doneAt).length / steps.length;
}

/** The quiet second line of a row. */
export function factsOf(
  entry: Entry,
  now: Date,
  { showCourse = false, short = false } = {},
): React.ReactNode[] {
  const { todo, work, tracked, steps, doneAt } = entry;
  if (tracked) return trackerFacts(tracked, entry, now, short);
  if (work && doneAt) return short ? [] : ["Ticked by itself"];
  if (work) return workFacts(work, now, showCourse).filter(Boolean);
  if (!todo) return [];
  const { due, minutes, repeat } = todo;
  return [
    steps.length > 0 && `${stepsDone(entry)} of ${steps.length}`,
    due && !doneAt && dueWords(due, now),
    minutes && !doneAt && minuteWords(minutes),
    repeat && !doneAt && !short && (
      <span key="repeat" className="whitespace-nowrap">
        <Repeat
          aria-hidden
          className="mr-1.25 inline-block size-3.5 align-[-2px]"
        />
        {repeatLabel(repeat)}
      </span>
    ),
  ].filter(Boolean);
}
