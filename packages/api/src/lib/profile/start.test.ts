import { describe, expect, it, vi } from "vitest";

import { firstThat, rankForStart } from "./start";

describe("the hand-ins for a start", () => {
  const handIn = (id: string, o: object = {}) => ({
    id,
    waitsFor: null,
    testsPassed: false,
    reviewedAt: null,
    isPage: false,
    ...o,
  });

  it("put proof first, then what shows itself, then the newest", () => {
    const ids = rankForStart(
      [
        handIn("newest"),
        handIn("waits", { waitsFor: "DEADLINE", testsPassed: true }),
        handIn("page", { isPage: true }),
        handIn("tested", { testsPassed: true }),
        handIn("both", { testsPassed: true, reviewedAt: new Date() }),
      ],
      (each) => each,
    ).map(({ id }) => id);
    expect(ids).toEqual(["both", "tested", "page", "newest"]);
  });

  it("go on to the next when one shows nothing, and stop when there are enough", async () => {
    const passes = vi.fn((n: number) => Promise.resolve(n !== 2));
    expect(await firstThat([1, 2, 3, 4, 5, 6, 7, 8], 3, passes)).toEqual([
      1, 3, 4,
    ]);
    expect(passes).toHaveBeenCalledTimes(6);
    expect(await firstThat([2], 3, passes)).toEqual([]);
  });
});
