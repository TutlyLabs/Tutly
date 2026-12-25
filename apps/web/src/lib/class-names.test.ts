import { describe, expect, it } from "vitest";

import { hasName, namedTogether } from "./class-names";

const cls = (courseId: string, number: number | null, title: string) => ({
  id: `${courseId}-${number}`,
  courseId,
  number,
  title,
});

describe("namedTogether", () => {
  const item = cls("one", 52, "session-52");
  const ids = (from: typeof item, others: (typeof item)[], batches = ["two"]) =>
    namedTogether(from, [from, ...others], batches).map(({ id }) => id);

  it("takes the class with the same number of the other batch", () => {
    const others = [cls("two", 52, "session-52"), cls("two", 51, "session-51")];
    expect(ids(item, others)).toEqual(["one-52", "two-52"]);
    expect(ids(item, others, [])).toEqual(["one-52"]);
  });

  it("leaves a different name there alone", () => {
    expect(ids(item, [cls("two", 52, "Closures")])).toEqual(["one-52"]);
    const named = cls("one", 52, "Closures");
    expect(ids(named, [cls("two", 52, "Closures")])).toEqual([
      "one-52",
      "two-52",
    ]);
  });

  it("never matches classes without a number", () => {
    const extra = cls("one", null, "Doubts");
    expect(ids(extra, [cls("two", null, "Doubts")])).toEqual(["one-null"]);
  });
});

it("knows a name from a number", () => {
  expect(["session-52", "The event loop"].map(hasName)).toEqual([false, true]);
});
