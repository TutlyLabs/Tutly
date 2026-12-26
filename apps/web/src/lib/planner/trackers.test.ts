import { describe, expect, it } from "vitest";

import { readList } from "@tutly/utils/planner";

import type { Changes, Tracker, TrackerEntry } from "./types";
import { entry, tracker } from "./test-kit";
import {
  addAmount,
  addTracker,
  removeTracker,
  restoreTracker,
  setNote,
  textOf,
  toggleDay,
  toggleItem,
  withIds,
} from "./tracker-edits";
import { forecastOf, isDoneOn, isEnded, trackedOf } from "./trackers";

/** The day of the drawing. */
const TODAY = "2026-12-24";
const NOW = new Date("2026-12-24T18:12:00+05:30");
const day = (ago: number) =>
  new Date(Date.UTC(2026, 11, 24 - ago)).toISOString().slice(0, 10);

const itemsOf = (count: number, group: string | null = null) =>
  Array.from({ length: count }, (_, index) => ({
    id: String(index + 1),
    title: `Item ${index + 1}`,
    group,
    link: null,
  }));

const trackOne = (one: Tracker, entries: TrackerEntry[] = []) =>
  trackedOf([one], entries)[0]!;
const tickOf = (one: Tracker, itemId: number, ago = 0) =>
  entry({ trackerId: one.id, itemId: String(itemId), day: day(ago) });

const applied = (one: Tracker, entries: TrackerEntry[], changes: Changes) => {
  const after = new Map(entries.map((item) => [item.id, item]));
  for (const { id, set } of changes.entries ?? [])
    after.set(id, { ...(after.get(id) ?? entry({ id, amount: 0 })), ...set });
  const set = changes.trackers?.[0]?.set;
  return trackOne(
    { ...one, ...set },
    [...after.values()].filter(({ deletedAt }) => !deletedAt),
  );
};

describe("a list", () => {
  it("goes on after the last one ticked, wherever that is", () => {
    const sheet = tracker({ items: itemsOf(6) });
    expect(trackOne(sheet).next?.id).toBe("1");
    const skipped = [tickOf(sheet, 1, 3), tickOf(sheet, 4, 1)];
    expect(trackOne(sheet, skipped).next?.id).toBe("5");
    const end = [...skipped, tickOf(sheet, 5), tickOf(sheet, 6)];
    expect(trackOne(sheet, end).next?.id).toBe("2");
  });

  it("counts by group and by day, without items that are gone", () => {
    const items = [...itemsOf(2, "Arrays"), { ...itemsOf(3, "Trees")[2]! }];
    const sheet = tracker({ items });
    const tracked = trackOne(sheet, [
      tickOf(sheet, 1, 1),
      tickOf(sheet, 3, 1),
      tickOf(sheet, 99, 1),
    ]);
    expect(tracked.done).toBe(2);
    expect(tracked.groups).toMatchObject([
      { name: "Arrays", done: 1 },
      { name: "Trees", done: 1 },
    ]);
    expect([...tracked.days]).toEqual([[day(1), 2]]);
  });

  it("ends with its last tick, and starts again without it", () => {
    const sheet = tracker({ items: itemsOf(2) });
    const almost = [tickOf(sheet, 1, 2)];
    const tracked = trackOne(sheet, almost);
    expect(isEnded(tracked)).toBe(false);
    const finished = applied(
      sheet,
      almost,
      toggleItem(tracked, sheet.items[1]!, NOW),
    );
    expect(finished.tracker.finishedAt).toEqual(NOW);
    expect(isEnded(finished)).toBe(true);
    const again = applied(
      finished.tracker,
      finished.entries,
      toggleItem(finished, sheet.items[1]!, NOW),
    );
    expect(again.tracker.finishedAt).toBeNull();
    expect(again.done).toBe(1);
  });

  it("keeps its ticks when it is changed", () => {
    const before = withIds([], readList("# Arrays\nTwo sum\nRotate"));
    expect(before.map(({ id }) => id)).toEqual(["1", "2"]);
    const after = withIds(
      before,
      readList("# Basics\nNew one\nRotate\n# Arrays\nTwo sum\nTwo sum"),
    );
    expect(after.map(({ id, title }) => [id, title])).toEqual([
      ["3", "New one"],
      ["2", "Rotate"],
      ["1", "Two sum"],
      ["4", "Two sum"],
    ]);
    expect(withIds(after, readList(textOf(after)))).toEqual(after);
  });
});

describe("the forecast", () => {
  /** 62 of 150 done, 12 a week in the last four weeks, as in the drawing. */
  const sheet = tracker({ items: itemsOf(150), perDay: 2 });
  const steady = Array.from({ length: 62 }, (_, index) =>
    // 48 within the last 28 days, the others before.
    tickOf(sheet, index + 1, index < 48 ? Math.floor(index / 2) : 40),
  );

  it("follows what was really done in the last weeks", () => {
    expect(forecastOf(trackOne(sheet, steady), TODAY)).toEqual({
      left: 88,
      day: "2027-02-14",
      perWeek: 12,
      exam: null,
      others: [
        { perDay: 2, day: "2027-02-06" },
        { perDay: 3, day: "2027-01-23" },
      ],
    });
  });

  it("follows the plan while there is little to go by", () => {
    const few = [tickOf(sheet, 1), tickOf(sheet, 2, 1)];
    const forecast = forecastOf(trackOne(sheet, few), TODAY);
    expect(forecast).toMatchObject({ day: "2027-03-08", perWeek: null });
    const open = tracker({ items: itemsOf(10) });
    expect(forecastOf(trackOne(open), TODAY)?.day).toBeNull();
  });

  it("counts today while nothing was done today", () => {
    const plan = tracker({ items: itemsOf(4), perDay: 2 });
    const dayAfter = (...ticks: TrackerEntry[]) =>
      forecastOf(trackOne(plan, ticks), TODAY)?.day;
    expect(dayAfter()).toBe("2026-12-25");
    expect(dayAfter(tickOf(plan, 1), tickOf(plan, 2))).toBe("2026-12-25");
  });

  it("does not punish somebody who has just begun", () => {
    const fresh = tracker({
      items: itemsOf(100),
      createdAt: new Date("2026-12-20T10:00:00+05:30"),
    });
    const ticks = Array.from({ length: 10 }, (_, index) =>
      tickOf(fresh, index + 1, Math.floor(index / 2)),
    );
    expect(forecastOf(trackOne(fresh, ticks), TODAY)).toMatchObject({
      perWeek: 14,
      day: "2027-02-07",
    });
  });

  it("turns around when there is an exam", () => {
    const syllabus = tracker({
      items: itemsOf(38),
      perDay: 1,
      until: "2027-01-18",
    });
    const ticks = Array.from({ length: 14 }, (_, index) =>
      tickOf(syllabus, index + 1, 30),
    );
    expect(forecastOf(trackOne(syllabus, ticks), TODAY)).toMatchObject({
      left: 24,
      exam: { day: "2027-01-18", days: 25, perDay: 1 },
    });
    const over = { ...syllabus, until: "2026-12-24" };
    expect(forecastOf(trackOne(over, ticks), TODAY)?.exam).toBeNull();
  });

  it("is only there for a list that is not finished", () => {
    const guitar = tracker({ kind: "AMOUNT", perDay: 20 });
    expect(forecastOf(trackOne(guitar), TODAY)).toBeNull();
    const done = tracker({ items: itemsOf(1) });
    expect(forecastOf(trackOne(done, [tickOf(done, 1)]), TODAY)).toBeNull();
  });
});

describe("a number a day, and yes or no", () => {
  it("adds up, so that nothing is lost", () => {
    const guitar = tracker({ kind: "AMOUNT", unit: "minutes", perDay: 20 });
    const { entries } = applied(guitar, [], addAmount(guitar, 15, TODAY));
    expect(isDoneOn(trackOne(guitar, entries), TODAY)).toBe(false);
    const more = applied(guitar, entries, addAmount(guitar, 10, TODAY));
    expect(more.days.get(TODAY)).toBe(25);
    expect(isDoneOn(more, TODAY)).toBe(true);
  });

  it("switches a day", () => {
    const walk = tracker({ kind: "DAILY" });
    const yes = applied(walk, [], toggleDay(trackOne(walk), TODAY, NOW));
    expect(isDoneOn(yes, TODAY)).toBe(true);
    const no = applied(walk, yes.entries, toggleDay(yes, TODAY, NOW));
    expect(isDoneOn(no, TODAY)).toBe(false);
  });

  it("has a line about a day that counts for nothing", () => {
    const guitar = tracker({ kind: "AMOUNT", perDay: 20 });
    const noted = applied(
      guitar,
      [],
      setNote(guitar, TODAY, "F chord rings at last.", NOW),
    );
    expect(noted.days.size).toBe(0);
    const empty = applied(
      guitar,
      noted.entries,
      setNote(guitar, TODAY, " ", NOW),
    );
    expect(empty.entries).toEqual([]);
  });
});

it("is added after the others, and comes back whole after a delete", () => {
  const sheet = tracker({ items: itemsOf(3), order: 4 });
  const added = addTracker([sheet], { title: "New", kind: "DAILY" });
  expect(added.trackers?.[0]).toMatchObject({
    id: added.id,
    set: { order: 5 },
  });
  const tracked = trackOne(sheet, [tickOf(sheet, 1)]);
  const removed = removeTracker(tracked, NOW);
  expect(removed.entries).toHaveLength(1);
  expect(restoreTracker(tracked)).toEqual({
    trackers: [{ id: sheet.id, set: { deletedAt: null } }],
    entries: [{ id: tracked.entries[0]!.id, set: { deletedAt: null } }],
  });
});
