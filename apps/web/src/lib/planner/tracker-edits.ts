import type { DayKey } from "@tutly/utils/engagement";
import type { ListItem } from "@tutly/utils/planner";
import { randomKey } from "@/lib/idempotency-key";
import { dayKeyOf } from "@tutly/utils/engagement";

import type { Tracked } from "./trackers";
import type {
  Change,
  Changes,
  Fields,
  SharedTracker,
  Tracker,
  TrackerEntry,
  TrackerItem,
} from "./types";

type EntryChange = Change<"entries">;

export type NewTracker = Partial<Fields<"trackers">> &
  Pick<Fields<"trackers">, "title" | "kind">;

export function addTracker(
  trackers: readonly Tracker[],
  fields: NewTracker,
): Changes & { id: string } {
  const id = randomKey();
  const last = trackers.reduce((most, { order }) => Math.max(most, order), 0);
  const order = Math.floor(last) + 1;
  return { id, trackers: [{ id, set: { ...fields, order } }] };
}

/** A copy at zero, of a ready-made tracker or of one behind a link. */
export const copyOf = (
  list: Omit<SharedTracker, "items" | "sharedBy"> & { items: ListItem[] },
  perDay: number | null,
): NewTracker => ({
  title: list.title,
  icon: list.icon,
  kind: list.kind,
  unit: list.unit,
  perDay,
  items: withIds([], list.items),
});

/**
 * Gives a changed list its ids. An item with the same words keeps its own, so
 * its tick stays when others are added, moved or taken out.
 */
export function withIds(
  before: readonly TrackerItem[],
  list: readonly ListItem[],
): TrackerItem[] {
  const kept = [...before];
  let last = before.reduce(
    (most, { id }) => Math.max(most, Number(id) || 0),
    0,
  );
  const idOf = (item: ListItem) => {
    const same = [
      ({ title, group }: TrackerItem) =>
        title === item.title && group === item.group,
      ({ title }: TrackerItem) => title === item.title,
    ];
    for (const isSame of same) {
      const at = kept.findIndex(isSame);
      if (at >= 0) return kept.splice(at, 1)[0]!.id;
    }
    return String(++last);
  };
  return list.map(({ title, group, link }) => ({
    id: idOf({ title, group, link }),
    title,
    group,
    link,
  }));
}

/** The list as it was typed, to change it. */
export function textOf(items: readonly TrackerItem[]): string {
  let group: string | null = null;
  const lines: string[] = [];
  for (const item of items) {
    if (item.group !== group) {
      group = item.group;
      if (lines.length > 0) lines.push("");
      lines.push(`# ${group ?? ""}`.trim());
    }
    lines.push(item.link ? `${item.title} ${item.link}` : item.title);
  }
  return lines.join("\n");
}

const untick = (id: string, now: Date): EntryChange => ({
  id,
  set: { deletedAt: now },
});

const setFinished = ({ tracker }: Tracked, finishedAt: Date | null) => [
  { id: tracker.id, set: { finishedAt } },
];

/** Ticks an item of a list, or takes the tick back. */
export function toggleItem(
  tracked: Tracked,
  { id: itemId }: TrackerItem,
  now: Date,
): Changes {
  const { tracker, ticked, done } = tracked;
  const known = ticked.get(itemId);
  if (known) {
    return {
      entries: [untick(known.id, now)],
      trackers: tracker.finishedAt ? setFinished(tracked, null) : [],
    };
  }
  const isLast = done + 1 === tracker.items.length;
  return {
    entries: [
      {
        // Every device makes the same one, so two ticks are one.
        id: `${tracker.id}:${itemId}`,
        set: {
          trackerId: tracker.id,
          itemId,
          day: dayKeyOf(now),
          amount: 1,
          deletedAt: null,
        },
      },
    ],
    trackers: isLast ? setFinished(tracked, now) : [],
  };
}

/** Minutes or pages of a day. */
export function addAmount(
  { id: trackerId }: Tracker,
  amount: number,
  day: DayKey,
): { entries: EntryChange[] } {
  const set = { trackerId, itemId: null, day, amount };
  return { entries: [{ id: `${trackerId}:${randomKey()}`, set }] };
}

/** Yes or no for one day. */
export function toggleDay(
  { tracker: { id: trackerId }, days }: Tracked,
  day: DayKey,
  now: Date,
): { entries: EntryChange[] } {
  const id = `${trackerId}:${day}`;
  if (days.has(day)) return { entries: [untick(id, now)] };
  const set = { trackerId, itemId: null, day, amount: 1, deletedAt: null };
  return { entries: [{ id, set }] };
}

/**
 * One step on: the next item of a list, what is left of the day, or yes.
 * Nothing when a list has come to its end.
 */
export function advance(tracked: Tracked, amount: number, now: Date): Changes {
  const { tracker, next } = tracked;
  const today = dayKeyOf(now);
  if (tracker.kind === "DAILY")
    return tracked.days.has(today) ? {} : toggleDay(tracked, today, now);
  if (tracker.kind === "AMOUNT") return addAmount(tracker, amount, today);
  return next ? toggleItem(tracked, next, now) : {};
}

/** Takes the last step of today back. */
export function takeBack({ tracker, entries }: Tracked, now: Date): Changes {
  const today = dayKeyOf(now);
  const [last] = entries
    .filter(({ day, amount }) => day === today && amount > 0)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  if (!last) return {};
  return {
    entries: [untick(last.id, now)],
    trackers: tracker.finishedAt
      ? [{ id: tracker.id, set: { finishedAt: null } }]
      : [],
  };
}

const noteId = (trackerId: string, day: DayKey) => `${trackerId}:note:${day}`;

/** A line about a day. An empty one goes away. */
export function setNote(
  { id: trackerId }: Tracker,
  day: DayKey,
  note: string,
  now: Date,
): { entries: EntryChange[] } {
  const id = noteId(trackerId, day);
  if (!note.trim()) return { entries: [untick(id, now)] };
  const set = { trackerId, itemId: null, day, note, deletedAt: null };
  return { entries: [{ id, set }] };
}

export const notesOf = ({ entries }: Tracked): TrackerEntry[] =>
  entries
    .filter(({ note }) => note.trim() !== "")
    .sort((a, b) => b.day.localeCompare(a.day));

/** The tracker and everything done for it. */
export const removeTracker = (
  { tracker, entries }: Tracked,
  now: Date,
): Changes => ({
  trackers: [{ id: tracker.id, set: { deletedAt: now } }],
  entries: entries.map(({ id }) => untick(id, now)),
});

export const restoreTracker = ({ tracker, entries }: Tracked): Changes => ({
  trackers: [{ id: tracker.id, set: { deletedAt: null } }],
  entries: entries.map(({ id }) => ({ id, set: { deletedAt: null } })),
});
