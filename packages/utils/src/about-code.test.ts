import { expect, it } from "vitest";

import { isAboutCode } from "./about-code";

it.each([
  ["HTML-CSS-JS (Batch-1) 2025-26", true],
  ["Full Stack Web Development (MERN)", true],
  ["Data Structures and Algorithms", true],
  ["Relational Databases and SQL", true],
  ["Programming in C", true],
  ["C++ basics", true],
  ["Computer Science", true],
  ["Introduction to Python", true],
  ["Spoken English 2026", false],
  ["Placement training: aptitude", false],
  ["Biology, spring 2026", false],
  ["Vitamin C and health", false],
  ["Reactions in organic chemistry", false],
])("%s: %s", (title, expected) => {
  expect(isAboutCode(title)).toBe(expected);
});
