import { describe, expect, it } from "vitest";

import type { Range } from "./ranges";
import { addRanges, joinRanges, parseRanges } from "./ranges";

describe("watched ranges", () => {
  it("count each part once", () => {
    expect(
      joinRanges([
        [50, 60],
        [0, 20],
        [10, 30],
        [31, 40],
        [5, 5],
      ]),
    ).toEqual([
      [0, 40],
      [50, 60],
    ]);
  });

  it("grow no faster than the budget", () => {
    const known: Range[] = [[100, 200]];
    expect(addRanges(known, [[150, 260]], 1000)).toEqual([[100, 260]]);
    expect(addRanges(known, [[150, 260]], 20)).toEqual([[100, 220]]);
    expect(addRanges(known, [[0, 300]], 120)).toEqual([[0, 220]]);
    expect(addRanges(known, [[100, 200]], 0)).toEqual(known);
    expect(addRanges(known, [[300, 400]], -5)).toEqual(known);
  });

  it("stay small when someone jumps about", () => {
    const jumps = Array.from(
      { length: 500 },
      (_, i): Range => [i * 10, i * 10 + 1 + (i % 5)],
    );
    const joined = joinRanges(jumps);
    expect(joined).toHaveLength(200);
    expect(joined).toEqual([...joined].sort((a, b) => a[0] - b[0]));
  });

  it("ignore anything malformed", () => {
    expect(parseRanges([[0, 5], [9, "x"], [3], null, [-1, 4]])).toEqual([
      [0, 5],
    ]);
    expect(parseRanges({ a: 1 })).toEqual([]);
  });
});
