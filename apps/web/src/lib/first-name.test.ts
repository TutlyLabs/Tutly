import { expect, it } from "vitest";

import { firstName } from "./first-name";

it.each([
  ["Ananya Rao", "Ananya"],
  ["K. Sai Krishna", "Sai"],
  ["MEERA SHAH", "Meera"],
  ["meera", "Meera"],
  ["  D V Prasad ", "Prasad"],
  ["Li Na", "Li Na"],
])("%s is called %s", (name, called) => {
  expect(firstName(name)).toBe(called);
});
