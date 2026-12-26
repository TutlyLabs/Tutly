import { expect, it } from "vitest";

import { rowOf } from "./download";

const student = (lastHere: Date | null) => ({
  person: { id: "s1", username: "24DIT05007", name: "Ananya Rao", image: null },
  mentor: null,
  section: "A",
  attended: 40,
  held: 52,
  handedIn: 12,
  work: 16,
  average: 7.5,
  points: 100,
  lastHere,
});

it("writes the day itself, because a file is opened later", () => {
  // Half past midnight in India is still the day before in UTC.
  const lastHere = new Date("2026-12-23T19:00:00Z");
  expect(rowOf(student(lastHere)).at(-1)).toBe("2026-12-24");
  expect(rowOf(student(null)).at(-1)).toBeNull();
});
