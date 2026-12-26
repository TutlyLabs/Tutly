import type { Entry } from "../planner/entries";
import type { Tracked } from "../planner/trackers";
import type { Todo } from "../planner/types";
import type { Task } from "./timer";

/** Only time can be added to a tracker by a timer. */
export const countsTime = ({ tracker }: Tracked) =>
  tracker.kind === "AMOUNT" && tracker.unit === "minutes";

const SHOWN = 5;

/**
 * What one can choose from: the first of the day, and always what is counted
 * in minutes, also once its day is full.
 */
export function choicesOf(
  open: readonly Entry[],
  all: readonly Entry[],
): Entry[] {
  const first = open.slice(0, SHOWN);
  const timed = all.filter(
    (entry) =>
      entry.tracked && countsTime(entry.tracked) && !first.includes(entry),
  );
  return [...first, ...timed];
}

/** What the timer runs for when it is started from a row. */
export function taskOf(
  { id, todo, tracked }: Pick<Entry, "id" | "todo" | "tracked">,
  title: string,
): Task {
  const own = tracked && countsTime(tracked) ? tracked.tracker.id : null;
  return { forId: id, title, trackerId: own ?? todo?.trackerId ?? null };
}

export interface Subject {
  entry: Entry | null;
  /** In large letters: the step, or the thing itself. */
  title: string;
  /** What the step belongs to. */
  of: string | null;
  /** Whether one can say that it is done. */
  step: Todo | null;
  canTick: boolean;
}

/** What it is about now. It moves on to the next step once one is ticked. */
export function subjectOf(
  { forId, title }: Pick<Task, "forId" | "title">,
  entries: readonly Entry[],
): Subject {
  const entry = entries.find(({ id }) => id === forId) ?? null;
  const nothing = { entry, title, of: null, step: null, canTick: false };
  if (!entry) return nothing;
  const { todo, work, tracked, steps } = entry;
  if (tracked) {
    const { next, tracker } = tracked;
    if (tracker.kind === "DAILY") return { ...nothing, canTick: !entry.doneAt };
    if (!next) return nothing;
    return { ...nothing, title: next.title, of: title, canTick: true };
  }
  if (work || !todo) return nothing;
  const step = steps.find(({ doneAt }) => !doneAt) ?? null;
  return {
    entry,
    title: step?.title ?? todo.title,
    of: step ? todo.title : null,
    step,
    canTick: !entry.doneAt,
  };
}
