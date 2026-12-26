import { describe, expect, it } from "vitest";

import type { Entry } from "../planner/entries";
import { entriesOf, todayOf } from "../planner/entries";
import { entry, NOW, todo, tracker } from "../planner/test-kit";
import { trackedOf } from "../planner/trackers";
import { choicesOf, taskOf } from "./task";

const practice = tracker({
  id: "guitar",
  kind: "AMOUNT",
  title: "Practice",
  unit: "minutes",
  perDay: 30,
});
const pages = { ...practice, id: "book", title: "Read", unit: "pages" };

function choices(minutes: number) {
  const todos = Array.from({ length: 7 }, (_, index) =>
    todo({ id: `todo-${index}`, order: index, day: "2026-12-26" }),
  );
  const added = entry({
    id: "added",
    trackerId: "guitar",
    itemId: null,
    day: "2026-12-26",
    amount: minutes,
  });
  const tracked = trackedOf([pages, practice], [added]);
  const all = entriesOf(todos, [], tracked, "2026-12-26");
  return choicesOf(todayOf(all, NOW).open, all);
}
const ids = (entries: Entry[]) => entries.map(({ id }) => id);
const FIRST = [0, 1, 2, 3, 4].map((index) => `todo-${index}`);

describe("what one can choose from", () => {
  it("always has what is counted in minutes", () => {
    expect(ids(choices(16))).toEqual([...FIRST, "tracker:guitar"]);
    // One can go on after the goal of the day.
    expect(ids(choices(30))).toEqual([...FIRST, "tracker:guitar"]);
  });

  it("adds the minutes to that tracker", () => {
    expect(taskOf(choices(16).at(-1)!, "Practice")).toEqual({
      forId: "tracker:guitar",
      title: "Practice",
      trackerId: "guitar",
    });
  });
});
