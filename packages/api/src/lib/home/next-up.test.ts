import { describe, expect, it } from "vitest";

import { inOrderToDo, watchNext } from "./next-up";

const NOW = new Date("2026-12-16T12:00:00Z");
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000);

const cls = (id: string, days: number, over = {}) => ({
  id,
  date: ago(days),
  live: false,
  hasVideo: true,
  isOpened: false,
  attended: false,
  counts: true,
  ...over,
});
const seen = { attended: true };
const watch = (classes: ReturnType<typeof cls>[], isNew = false) =>
  watchNext(classes, isNew, NOW).map(({ id, tag }) =>
    tag ? `${id} ${tag}` : id,
  );

describe("what to watch next", () => {
  it("is the new class, then missed ones, then the newest", () => {
    expect(
      watch([
        cls("52", 2),
        cls("51", 4, seen),
        cls("50", 6, seen),
        cls("49", 8),
        cls("48", 9, seen),
      ]),
    ).toEqual(["52 NEW", "49 MISSED", "51"]);
  });

  it("does not call a class new after a week, or once it was opened", () => {
    expect(watch([cls("52", 8)])).toEqual(["52 MISSED"]);
    expect(watch([cls("52", 8, { counts: false })])).toEqual(["52"]);
    expect(watch([cls("52", 2, { isOpened: true })])).toEqual(["52"]);
    expect(watch([cls("52", 2, seen)])).toEqual(["52"]);
  });

  it("offers a missed class only when there is something to watch", () => {
    expect(
      watch([
        cls("52", 1, seen),
        cls("51", 9, { hasVideo: false }),
        cls("50", 10),
      ]),
    ).toEqual(["50 MISSED", "52", "51"]);
  });

  it("has a running class on top, for everybody", () => {
    const live = cls("53", 0, { live: true, hasVideo: false });
    expect(watch([live, cls("52", 1)])).toEqual(["53 NEW", "52 MISSED"]);
    expect(watch([{ ...live, isOpened: true }, cls("52", 1)])).toEqual([
      "53",
      "52 MISSED",
    ]);
    expect(watch([live, cls("2", 1), cls("1", 2)], true)).toEqual([
      "53",
      "1",
      "2",
    ]);
  });

  it("starts somebody new at the first class", () => {
    const four = [cls("4", 1), cls("3", 2), cls("2", 3), cls("1", 4)];
    expect(watch(four, true)).toEqual(["1", "2", "3"]);
  });
});

it("puts a due date ahead first, then the newest class", () => {
  const work = (id: string, days: number, due?: number) => ({
    id,
    givenAt: ago(days),
    dueDate: due === undefined ? null : ago(due),
  });
  const order = inOrderToDo(
    [
      work("old", 40),
      work("late", 9, 2),
      work("new", 1),
      work("due", 20, -3),
      work("soon", 30, -1),
    ],
    NOW,
  );
  expect(order.map(({ id }) => id)).toEqual([
    "soon",
    "due",
    "new",
    "late",
    "old",
  ]);
});
