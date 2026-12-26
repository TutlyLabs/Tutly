import type { DayKey } from "@tutly/utils/engagement";
import { addDays, dayKeyOf, daysBetween } from "@tutly/utils/engagement";

import type { Tracker, TrackerEntry, TrackerItem } from "./types";

export interface Group {
  name: string | null;
  items: TrackerItem[];
  done: number;
}

/** A tracker with everything that was done for it. */
export interface Tracked {
  tracker: Tracker;
  entries: TrackerEntry[];
  /** How much on each day that has something. */
  days: ReadonlyMap<DayKey, number>;
  /** Items that are ticked, and when. */
  ticked: ReadonlyMap<string, TrackerEntry>;
  /** Of a list: how many are done. */
  done: number;
  groups: Group[];
  /** The item to go on with. */
  next: TrackerItem | null;
}

const latestFirst = (a: TrackerEntry, b: TrackerEntry) =>
  b.day.localeCompare(a.day) || b.createdAt.getTime() - a.createdAt.getTime();

/** The first open one after the last one ticked, so one can start anywhere. */
function nextOf(
  items: readonly TrackerItem[],
  ticked: ReadonlyMap<string, TrackerEntry>,
): TrackerItem | null {
  const isOpen = ({ id }: TrackerItem) => !ticked.has(id);
  const [last] = [...ticked.values()].sort(latestFirst);
  const at = items.findIndex(({ id }) => id === last?.itemId);
  return items.slice(at + 1).find(isOpen) ?? items.find(isOpen) ?? null;
}

function track(tracker: Tracker, entries: TrackerEntry[]): Tracked {
  const known = new Set(tracker.items.map(({ id }) => id));
  const ticked = new Map<string, TrackerEntry>();
  const days = new Map<DayKey, number>();
  for (const entry of entries) {
    const { itemId, day, amount } = entry;
    // An item that was taken out of the list no longer counts.
    if (itemId !== null && !known.has(itemId)) continue;
    if (itemId !== null) ticked.set(itemId, entry);
    if (amount > 0) days.set(day, (days.get(day) ?? 0) + amount);
  }
  const groups: Group[] = [];
  for (const item of tracker.items) {
    let group = groups.find(({ name }) => name === item.group);
    if (!group) groups.push((group = { name: item.group, items: [], done: 0 }));
    group.items.push(item);
    if (ticked.has(item.id)) group.done += 1;
  }
  return {
    tracker,
    entries,
    days,
    ticked,
    done: ticked.size,
    groups,
    next: nextOf(tracker.items, ticked),
  };
}

export function trackedOf(
  trackers: readonly Tracker[],
  entries: readonly TrackerEntry[],
): Tracked[] {
  const byTracker = new Map<string, TrackerEntry[]>();
  for (const entry of entries) {
    const list = byTracker.get(entry.trackerId);
    if (list) list.push(entry);
    else byTracker.set(entry.trackerId, [entry]);
  }
  return [...trackers]
    .sort(
      (a, b) =>
        a.order - b.order || a.createdAt.getTime() - b.createdAt.getTime(),
    )
    .map((tracker) => track(tracker, byTracker.get(tracker.id) ?? []));
}

/** What makes a day done. Null for a list without a number a day. */
export const goalOf = ({ kind, perDay }: Tracker): number | null =>
  kind === "DAILY" ? 1 : perDay;

export const isDoneOn = ({ tracker, days }: Tracked, day: DayKey) => {
  const goal = goalOf(tracker);
  return goal !== null && (days.get(day) ?? 0) >= goal;
};

/** Every item of the list is ticked. */
export const isWhole = ({ tracker, next }: Tracked) =>
  tracker.items.length > 0 && next === null;

export const isEnded = (tracked: Tracked) =>
  tracked.tracker.finishedAt !== null || isWhole(tracked);

// ─── Forecast ───────────────────────────────────────────────────────────────

/** The average of these days says how fast it goes. */
const LOOK_BACK_DAYS = 28;
/** With fewer active days it is only a plan. */
const ENOUGH_DAYS = 5;
/** Further away a date says nothing. */
const FURTHEST_DAYS = 3 * 365;

export interface Forecast {
  left: number;
  /** The day it will be done, `null` when nothing can be said. */
  day: DayKey | null;
  /** How many a week, when it rests on what was really done. */
  perWeek: number | null;
  /** With an end: how many a day are needed until then. */
  exam: { day: DayKey; days: number; perDay: number } | null;
  /** What another number a day would give. */
  others: { perDay: number; day: DayKey }[];
}

/** `last` is the last day that is over: today only once something was done. */
export const finishDay = (left: number, perDay: number, last: DayKey) => {
  const days = Math.ceil(left / perDay);
  return days <= FURTHEST_DAYS ? addDays(last, days) : null;
};

function paceOf({ tracker, days }: Tracked, today: DayKey): number | null {
  const from = addDays(today, 1 - LOOK_BACK_DAYS);
  const lately = [...days].filter(([day]) => day >= from && day <= today);
  if (lately.length < ENOUGH_DAYS) return null;
  const firstDay = [dayKeyOf(tracker.createdAt), ...days.keys()].sort()[0]!;
  const length = Math.min(LOOK_BACK_DAYS, daysBetween(firstDay, today) + 1);
  return lately.reduce((sum, [, amount]) => sum + amount, 0) / length;
}

/** Only for lists, which have an end. It says a date and never judges. */
export function forecastOf(tracked: Tracked, today: DayKey): Forecast | null {
  const { tracker, done } = tracked;
  const left = tracker.items.length - done;
  if (tracker.kind !== "LIST" || left === 0) return null;
  const pace = paceOf(tracked, today);
  const { perDay, until } = tracker;
  const rate = pace ?? perDay;
  const days = until ? daysBetween(today, until) : 0;
  const first = perDay ?? 1;
  const last = tracked.days.has(today) ? today : addDays(today, -1);
  return {
    left,
    day: rate ? finishDay(left, rate, last) : null,
    perWeek: pace && Math.max(1, Math.round(pace * 7)),
    exam:
      until && days > 0
        ? { day: until, days, perDay: Math.ceil(left / days) }
        : null,
    others: [first, first + 1].flatMap((count) => {
      const day = finishDay(left, count, last);
      return day ? [{ perDay: count, day }] : [];
    }),
  };
}
