import { describe, expect, it } from "vitest";

import { readLine } from "@tutly/utils/planner";

import type { Todo } from "./types";
import {
  addStep,
  addTodo,
  moveTo,
  place,
  remove,
  restore,
  tick,
  tickStep,
  untick,
} from "./edits";
import { entriesOf, todayOf } from "./entries";
import { applied, NOW, todo, work } from "./test-kit";

const entryOf = (todos: readonly Todo[], id: string) =>
  entriesOf(todos, []).find((entry) => entry.id === id)!;
const LATER = new Date(NOW.getTime() + 60_000);

describe("adding", () => {
  it("takes the day of the line, else the one of the list", () => {
    const before = [todo({ order: 4.5 })];
    const add = (text: string, day: string | null) =>
      addTodo(before, readLine(text, NOW), day).set;
    expect(add("Record monday 10am", null)).toEqual({
      title: "Record",
      day: "2026-12-28",
      time: "10:00",
      due: null,
      repeat: null,
      minutes: null,
      order: 5,
    });
    expect(add("Record", "2026-12-26").day).toBe("2026-12-26");
    expect(add("Record", null).day).toBeNull();
  });

  it("puts steps after each other", () => {
    const record = todo();
    const first = addStep([record], record.id, "One");
    const second = addStep(applied([record], [first]), record.id, "Two");
    expect([first.set.order, second.set.order]).toEqual([1, 2]);
  });
});

describe("ticking", () => {
  const daily = { every: "day", step: 1 } as const;

  it("finishes the open steps too, and takes them back together", () => {
    const record = todo();
    const early = new Date(NOW.getTime() - 60_000);
    const steps = [
      todo({ parentId: record.id, doneAt: early }),
      todo({ parentId: record.id }),
    ];
    const before = [record, ...steps];
    const done = applied(before, tick(entryOf(before, record.id), before, NOW));
    expect(done.every(({ doneAt }) => doneAt)).toBe(true);
    const undone = applied(done, untick(entryOf(done, record.id), done, LATER));
    expect(undone).toEqual(before);
  });

  it("makes the next one of a repeat, once, with its steps open", () => {
    const water = todo({ id: "water", repeat: daily, day: "2026-12-22" });
    const step = todo({ id: "step", parentId: "water", title: "Balcony" });
    const before = [water, step];
    const done = applied(before, tick(entryOf(before, "water"), before, NOW));
    expect(entryOf(done, "water~2026-12-27")).toMatchObject({
      doneAt: null,
      todo: { day: "2026-12-27", repeat: daily },
      steps: [{ id: "step~2026-12-27", title: "Balcony", doneAt: null }],
    });

    const undone = applied(done, untick(entryOf(done, "water"), done, LATER));
    expect(undone).toEqual(before);
    const again = tick(entryOf(undone, "water"), undone, LATER);
    expect(applied(undone, again)).toHaveLength(4);
  });

  it("never opens a later one again that is done", () => {
    const water = todo({ id: "water", repeat: daily });
    let todos = [water];
    for (const id of ["water", "water~2026-12-27"])
      todos = applied(todos, tick(entryOf(todos, id), todos, NOW));
    expect(todos.map(({ id }) => id)).toEqual([
      "water",
      "water~2026-12-27",
      "water~2026-12-28",
    ]);
    const undone = applied(todos, untick(entryOf(todos, "water"), todos, NOW));
    expect(undone[1]?.doneAt).toEqual(NOW);
    const again = applied(
      undone,
      tick(entryOf(undone, "water"), undone, LATER),
    );
    expect(again[1]?.doneAt).toEqual(NOW);
  });

  it("leaves course work alone, which ticks itself", () => {
    const [entry] = entriesOf([], [work()]);
    expect(tick(entry!, [], NOW)).toEqual([]);
  });

  it("switches a step", () => {
    const step = todo();
    expect(tickStep(step, NOW).set.doneAt).toEqual(NOW);
    expect(tickStep({ ...step, doneAt: NOW }, LATER).set.doneAt).toBeNull();
  });
});

it("deletes a todo with its steps, and brings all back", () => {
  const record = todo();
  const step = todo({ parentId: record.id });
  const changes = remove(entryOf([record, step], record.id), NOW);
  expect(applied([record, step], changes)).toEqual([]);
  expect(applied([record, step], [...changes, ...restore(changes)])).toEqual([
    record,
    step,
  ]);
});

describe("moving", () => {
  it("plans course work with nothing but its day and place", () => {
    const [entry] = entriesOf([], [work({ key: "class:a" })]);
    expect(moveTo(entry!, "2026-12-28")).toEqual({
      id: "class:a",
      set: { day: "2026-12-28", order: entry!.order },
    });
    expect(moveTo(entryOf([todo({ id: "a" })], "a"), null)).toEqual({
      id: "a",
      set: { day: null },
    });
  });

  const day = "2026-12-26";
  const titlesAfter = (todos: Todo[], from: number, to: number) => {
    const { open } = todayOf(entriesOf(todos, []), NOW);
    const entry = open[from]!;
    const others = open.filter((other) => other !== entry);
    const after = applied(todos, place(entry, others, to, day));
    return todayOf(entriesOf(after, []), NOW).open.map(
      (item) => item.todo?.title,
    );
  };

  it("puts an entry where it was dropped", () => {
    const todos = ["a", "b", "c", "d"].map((title) => todo({ title }));
    expect(titlesAfter(todos, 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(titlesAfter(todos, 3, 0)).toEqual(["d", "a", "b", "c"]);
    expect(titlesAfter(todos, 1, 3)).toEqual(["a", "c", "d", "b"]);
  });

  it("still works when there is no room between two numbers", () => {
    const todos = ["a", "b", "c"].map((title, index) =>
      todo({ id: title, title, order: index < 2 ? 1 : 2 }),
    );
    expect(titlesAfter(todos, 2, 1)).toEqual(["a", "c", "b"]);
  });

  it("moves between course work without touching the others", () => {
    const works = [work({ title: "One" }), work({ title: "Two" })];
    const own = todo({ title: "Own" });
    const { open } = todayOf(entriesOf([own], works), NOW);
    const changes = place(open[2]!, open.slice(0, 2), 1, day);
    expect(changes).toHaveLength(1);
    const after = entriesOf(applied([own], changes), works);
    expect(
      todayOf(after, NOW).open.map((item) => item.work?.title ?? "Own"),
    ).toEqual(["One", "Own", "Two"]);
  });
});
