import { describe, expect, it } from "vitest";

import { clockOf, mergeChange } from "./merge";
import { todoTable } from "./tables";

const NOW = new Date("2026-12-26T12:00:00Z");
const clock = clockOf(NOW.getTime(), NOW);
const ago = (seconds: number) => NOW.getTime() - seconds * 1000;

const merge = (
  stored: ReturnType<typeof mergeChange<typeof todoTable.empty>>,
  change: Change,
) => mergeChange(todoTable.empty, stored, change, clock);
type Change = Parameters<typeof mergeChange<typeof todoTable.empty>>[2];
const apply = (changes: Change[]) =>
  changes.reduce<ReturnType<typeof merge>>(
    (stored, change) => merge(stored, change) ?? stored,
    null,
  );

const orders = <T>(items: T[]): T[][] =>
  items.length < 2
    ? [items]
    : items.flatMap((item, index) =>
        orders(items.filter((_, other) => other !== index)).map((rest) => [
          item,
          ...rest,
        ]),
      );

describe("merging changes of several devices", () => {
  const changes: Change[] = [
    {
      set: { title: "Record", order: 1 },
      at: { title: ago(60), order: ago(60) },
    },
    { set: { title: "DBMS record" }, at: { title: ago(30) } },
    { set: { day: "2026-12-28" }, at: { day: ago(50) } },
    { set: { doneAt: new Date(ago(20)) }, at: { doneAt: ago(20) } },
    // The same moment on two devices.
    { set: { note: "a" }, at: { note: ago(10) } },
    { set: { note: "b" }, at: { note: ago(10) } },
  ];

  it("ends the same in every order", () => {
    const expected = apply(changes);
    expect(expected?.fields).toMatchObject({
      title: "DBMS record",
      day: "2026-12-28",
      order: 1,
      doneAt: new Date(ago(20)),
    });
    for (const order of orders(changes)) expect(apply(order)).toEqual(expected);
  });

  it("does nothing the second time", () => {
    const stored = apply(changes);
    for (const change of changes) expect(merge(stored, change)).toBeNull();
  });
});

describe("the clock of a device", () => {
  it("is corrected by what it says now", () => {
    const hour = 60 * 60_000;
    const end = new Date(NOW.getTime() + hour);
    const [set, at] = [{ doneAt: end }, { doneAt: NOW.getTime() }];
    const merge = (isExact: boolean) =>
      mergeChange(todoTable.empty, null, { set, at }, clock, isExact);
    expect(merge(false)?.fields.doneAt).toEqual(NOW);
    expect(merge(true)?.fields.doneAt).toEqual(end);

    const slow = clockOf(NOW.getTime() - hour, NOW);
    expect(slow.correct(ago(60) - hour)).toEqual(new Date(ago(60)));
    const fast = clockOf(NOW.getTime() + hour, NOW);
    expect(fast.correct(ago(60) + hour)).toEqual(new Date(ago(60)));
  });

  it("never brings a change from the future", () => {
    expect(clock.correct(NOW.getTime() + 60_000)).toEqual(NOW);
    expect(clock.correct()).toEqual(NOW);
  });
});
