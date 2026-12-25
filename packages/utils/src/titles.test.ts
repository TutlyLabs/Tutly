import { describe, expect, it } from "vitest";

import { classTitle, folderTitle, numberInTitle } from "./titles";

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
