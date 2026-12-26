import type React from "react";
import { Repeat } from "lucide-react";

import { classHref } from "@/components/learn/ClassRow";
import type { Entry } from "@/lib/planner/entries";
import type { WorkItem } from "@/lib/planner/types";
import { capital, dayName } from "@/lib/when";
import { repeatLabel } from "@tutly/utils/planner";
import { classTitle, numberInTitle } from "@tutly/utils/titles";

import { dueWords, minuteWords } from "./words";

const JOIN_BEFORE_MS = 10 * 60_000;

export const titleOf = ({ work, todo }: Entry): string => {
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

/** The quiet second line of a row. */
export function factsOf(
  entry: Entry,
  now: Date,
  { showCourse = false, short = false } = {},
): React.ReactNode[] {
  const { todo, work, steps, doneAt } = entry;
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
