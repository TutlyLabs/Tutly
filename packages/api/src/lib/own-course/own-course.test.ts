import { describe, expect, it } from "vitest";

import type { OwnClass } from "../../schemas/own-course";
import { nextOf } from "./read";
import { classForToday } from "./today";

/** A Wednesday, noon in India. */
const NOW = new Date("2026-12-16T12:00:00+05:30");
const at = (day: number) => new Date(`2026-12-${day}T18:00:00+05:30`);

/** "done 14", "open 15" or "" for one that was never opened. */
const classes = (...states: string[]): OwnClass[] =>
  states.map((state, index) => {
    const [word, day] = state.split(" ");
    const date = day ? at(Number(day)) : null;
    return {
      id: String(index + 1),
      number: index + 1,
      title: `Class ${index + 1}`,
      lengthSec: null,
      doneAt: word === "done" ? date : null,
      lastAt: date,
      resumeAtSec: null,
      percent: null,
    };
  });

describe("the next class", () => {
  it.each([
    ["begins with the first", classes("", "", ""), "1"],
    ["goes on where one stopped", classes("done 14", "open 15", ""), "2"],
    ["follows the last one", classes("done 14", "done 15", ""), "3"],
    ["follows a jump ahead", classes("done 14", "", "done 15", ""), "4"],
    ["comes back to what was left out", classes("done 14", "", "done 15"), "2"],
    ["is none at the end", classes("done 14", "done 15"), null],
  ])("%s", (_name, list, expected) => {
    expect(nextOf(list)).toBe(expected);
  });
});

describe("the class for today", () => {
  it("rests once the week has enough", () => {
    // Monday is the 14th.
    const two = classes("done 14", "done 15", "", "");
    expect(classForToday(two, 3, NOW)).toBe("3");
    expect(classForToday(two, 2, NOW)).toBeNull();
    const before = classes("done 11", "done 12", "done 13", "");
    expect(classForToday(before, 3, NOW)).toBe("4");
  });

  it("is one a day, unless the week needs more", () => {
    const today = classes("done 16", "", "");
    expect(classForToday(today, 7, NOW)).toBeNull();
    expect(classForToday(today, 8, NOW)).toBe("2");
  });
});
