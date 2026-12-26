import { expect, it } from "vitest";

import { nextWeekTitle, toWeeks } from "./weeks";

it("puts classes into weeks, the one with the newest class first", () => {
  const folder = { id: "a", title: "week-2" };
  const classes = [
    { n: 4, folder },
    { n: 3, folder: null },
    { n: 2, folder },
    { n: 1, folder: { id: "b", title: "Basics" } },
  ];
  expect(
    toWeeks(classes).map(({ title, classes }) => [
      title,
      classes.map(({ n }) => n),
    ]),
  ).toEqual([
    ["Week 2", [4, 2]],
    ["Classes", [3]],
    ["Basics", [1]],
  ]);
});

it("names the week after the last one", () => {
  const titles = (...all: string[]) => all.map((title) => ({ title }));
  expect(nextWeekTitle(titles("week-9", "Week 17", "Extras"))).toBe("Week 18");
  expect(nextWeekTitle([])).toBe("Week 1");
  expect(nextWeekTitle(titles("Basics"))).toBeNull();
});
