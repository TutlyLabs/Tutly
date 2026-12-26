import type { DayKey } from "@tutly/utils/engagement";
import { addDays, dayKeyOf, daysBetween } from "@tutly/utils/engagement";
import { nextDay } from "@tutly/utils/planner";

import type { Todo, WorkItem } from "./types";

/** One row of a list: an own todo, or course work that ticks itself. */
export interface Entry {
  id: string;
  /** For course work only its day and place, once the student chose them. */
  todo: Todo | null;
  work: WorkItem | null;
  steps: Todo[];
  /** India time, "17:00". */
  time: string | null;
  order: number;
  doneAt: Date | null;
  /** A later day of a repeat. It is made when the one before is ticked. */
  isAhead?: true;
}

/** Work with a date is on the list from this many days before it. */
const DUE_SOON_DAYS = 7;
/** Older todos are offered together instead of filling the day. */
const OLD_DAYS = 7;
const HOUR_MS = 60 * 60_000;

export const isCourseKey = (id: string) => /^(?:class|assignment):/.test(id);

/** "17:00" in India. */
export const clockOf = (at: Date) =>
  new Date(at.getTime() + 330 * 60_000).toISOString().slice(11, 16);

const byOrder = (a: Todo, b: Todo) =>
  a.order - b.order ||
  a.createdAt.getTime() - b.createdAt.getTime() ||
  a.id.localeCompare(b.id);

export function entriesOf(
  todos: readonly Todo[],
  work: readonly WorkItem[],
): Entry[] {
  const steps = new Map<string, Todo[]>();
  const plans = new Map<string, Todo>();
  const own: Todo[] = [];
  for (const todo of todos) {
    if (todo.parentId)
      steps.set(todo.parentId, [...(steps.get(todo.parentId) ?? []), todo]);
    else if (isCourseKey(todo.id)) plans.set(todo.id, todo);
    else own.push(todo);
  }
  return [
    ...work.map((item, index): Entry => {
      const todo = plans.get(item.key) ?? null;
      return {
        id: item.key,
        todo,
        work: item,
        steps: [],
        time: item.kind === "LIVE" && item.heldAt ? clockOf(item.heldAt) : null,
        // Above the own ones, until the student moves it.
        order: todo?.order ?? index - 1000,
        doneAt: item.doneAt,
      };
    }),
    ...own.map(
      (todo): Entry => ({
        id: todo.id,
        todo,
        work: null,
        steps: (steps.get(todo.id) ?? []).sort(byOrder),
        time: todo.time,
        order: todo.order,
        doneAt: todo.doneAt,
      }),
    ),
  ];
}

/** The day of an entry, `null` for "Later". */
export function dayOf({ todo, work }: Entry, today: DayKey): DayKey | null {
  if (todo) return todo.day;
  if (work?.kind === "LIVE" && work.heldAt) return dayKeyOf(work.heldAt);
  return work?.due?.slice(0, 10) ?? today;
}

/** With a time by the time; the others stand between morning and afternoon. */
function inOrder(entries: Entry[], from = "12:00"): Entry[] {
  const timeOf = ({ time }: Entry) => time ?? from;
  return entries.sort(
    (a, b) =>
      timeOf(a).localeCompare(timeOf(b)) ||
      Number(a.time === null) - Number(b.time === null) ||
      a.order - b.order ||
      a.id.localeCompare(b.id),
  );
}

const isOn = (at: Date | null, day: DayKey) =>
  at !== null && dayKeyOf(at) === day;
const latestFirst = (a: Entry, b: Entry) =>
  (b.doneAt?.getTime() ?? 0) - (a.doneAt?.getTime() ?? 0);

export interface Today {
  open: Entry[];
  done: Entry[];
  /** Own todos from before a longer time away. */
  old: Entry[];
}

/** What is left of other days belongs to today, without a word about it. */
export function todayOf(
  entries: readonly Entry[],
  now: Date,
  dueWithin = DUE_SOON_DAYS,
): Today {
  const today = dayKeyOf(now);
  const open: Entry[] = [];
  const old: Entry[] = [];
  for (const entry of entries) {
    const { todo, work, doneAt } = entry;
    const day = dayOf(entry, today);
    if (doneAt || !day) continue;
    if (work?.kind === "LIVE") {
      if (day === today && work.endsAt && work.endsAt > now) open.push(entry);
    } else if (work && !todo) {
      if (day <= addDays(today, dueWithin)) open.push(entry);
    } else if (day <= today) {
      const isOld =
        !work && !todo?.repeat && daysBetween(day, today) > OLD_DAYS;
      (isOld ? old : open).push(entry);
    }
  }
  // Something that begins within the hour goes to the top.
  const soon = new Date(now.getTime() + HOUR_MS);
  const from = isOn(soon, today) ? clockOf(soon) : "23:59";
  return {
    open: inOrder(open, from > "12:00" ? from : "12:00"),
    old: inOrder(old),
    done: entries.filter(({ doneAt }) => isOn(doneAt, today)).sort(latestFirst),
  };
}

/** The later days of a repeat that fall on `day`. */
function repeatsOn(entry: Entry, day: DayKey, today: DayKey): boolean {
  const { todo, doneAt } = entry;
  if (!todo?.repeat || !todo.day || doneAt) return false;
  const start = todo.day < today ? today : todo.day;
  if (day <= start) return false;
  return nextDay(todo.repeat, todo.day, addDays(day, -1)) === day;
}

/** One day of the week: done things in the past, plans ahead. */
export function listOf(
  entries: readonly Entry[],
  day: DayKey,
  now: Date,
): Entry[] {
  const today = dayKeyOf(now);
  if (day === today) {
    const { open, old, done } = todayOf(entries, now, 0);
    return [...done.reverse(), ...open, ...old];
  }
  if (day < today) {
    return entries
      .filter(({ doneAt }) => isOn(doneAt, day))
      .sort(latestFirst)
      .reverse();
  }
  return inOrder(
    entries.flatMap((entry): Entry[] => {
      if (entry.doneAt) return [];
      if (dayOf(entry, today) === day) return [entry];
      return repeatsOn(entry, day, today)
        ? [{ ...entry, id: `${entry.id}@${day}`, steps: [], isAhead: true }]
        : [];
    }),
  );
}

export const laterOf = (entries: readonly Entry[]): Entry[] =>
  inOrder(entries.filter(({ todo, doneAt }) => todo && !todo.day && !doneAt));

/** A live class has its place, and what is done or not made yet stays. */
export const isMovable = ({ work, doneAt, isAhead }: Entry) =>
  !doneAt && !isAhead && work?.kind !== "LIVE";
