import { describe, expect, it } from "vitest";

import { inLanes } from "./in-lanes";

const tick = () => new Promise((done) => setTimeout(done, 1));

describe("inLanes", () => {
  it("does everything once, never more than a few at a time", async () => {
    const items = Array.from({ length: 11 }, (_, index) => index);
    const done: number[] = [];
    let running = 0;
    let most = 0;
    await inLanes(items, 3, async (item) => {
      most = Math.max(most, ++running);
      await tick();
      running--;
      done.push(item);
    });
    expect(done.sort((a, b) => a - b)).toEqual(items);
    expect(most).toBe(3);
  });

  it("stops when nobody needs the rest", async () => {
    const done: number[] = [];
    await inLanes(
      [1, 2, 3, 4],
      1,
      async (item) => {
        await tick();
        done.push(item);
      },
      () => done.length === 2,
    );
    expect(done).toEqual([1, 2]);
  });
});
