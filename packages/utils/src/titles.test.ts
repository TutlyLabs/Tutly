import { describe, expect, it } from "vitest";

import {
  classTitle,
  folderTitle,
  numberClasses,
  numberInTitle,
} from "./titles";

describe("classTitle", () => {
  it.each([
    ["session-52", "Class 52", 52],
    ["Session 07", "Class 7", 7],
    ["class_12", "Class 12", 12],
    ["3", "Class 3", 3],
    [" session-100 ", "Class 100", 100],
    ["Session 5: closures", "Session 5: closures", null],
    ["React fundamentals", "React fundamentals", null],
    ["ES6", "ES6", null],
    ["2026", "2026", null],
    ["", "", null],
  ])("%s", (title, shown, number) => {
    expect(classTitle(title)).toBe(shown);
    expect(numberInTitle(title)).toBe(number);
  });
});

describe("folderTitle", () => {
  it.each([
    ["week-16", "Week 16"],
    ["WEEK 03", "Week 3"],
    ["module_2", "Module 2"],
    ["Week 4: arrays", "Week 4: arrays"],
    ["DSA 2", "DSA 2"],
    ["Extras", "Extras"],
  ])("%s", (title, shown) => {
    expect(folderTitle(title)).toBe(shown);
  });
});

describe("numberClasses", () => {
  it.each([
    ["counts when no title has one", ["Arrays", "10 tips"], [1, 2]],
    ["reads them, also after a gap", ["session-1", "Day 3", "52"], [1, 3, 52]],
    [
      "keeps the number of a class that got a name",
      ["The DOM", "session-2", "Closures", "Storage", "session-5", "Events"],
      [1, 2, 3, 4, 5, 6],
    ],
    [
      "gives none to a class in between",
      ["session-1", "Doubts", "session-2"],
      [1, null, 2],
    ],
    ["does not guess", ["session-1", "Doubts", "session-4"], [1, null, 4]],
  ])("%s", (_, titles, numbers) => {
    expect(numberClasses(titles)).toEqual(numbers);
  });
});
