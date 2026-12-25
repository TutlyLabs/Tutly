import { expect, it } from "vitest";

import { classNumbers } from "./class-numbers";

it("numbers the classes of each course alone", () => {
  const classes = [
    ["js", "session-7"],
    ["css", "Intro"],
    ["js", "Closures"],
    ["css", "Flexbox"],
  ].map(([courseId, title]) => ({
    id: title!,
    courseId: courseId!,
    title: title!,
  }));
  expect(Object.fromEntries(classNumbers(classes))).toEqual({
    "session-7": 7,
    Closures: 8,
    Intro: 1,
    Flexbox: 2,
  });
});
