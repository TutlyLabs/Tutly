import { expect, it } from "vitest";

import { nextToMark } from "./next-to-mark";

const list = (marks: string) =>
  [...marks].map((mark, index) => ({
    id: String(index),
    isMarked: mark === "x",
  }));
const next = (marks: string, id: string) => nextToMark(list(marks), id)?.id;

it("goes on to the next one without a mark", () => {
  expect(next("..x.", "1")).toBe("3");
});

it("starts from the top again after the last one", () => {
  expect(next("x..x", "3")).toBe("1");
});

it("never offers the one that is open, and ends when all are marked", () => {
  expect(next("x.x", "1")).toBeUndefined();
  expect(next("xxx", "0")).toBeUndefined();
});
