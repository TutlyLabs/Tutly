import { describe, expect, it, vi } from "vitest";

import { findSameAssignments } from "./copy-assignments";

vi.mock("server-only", () => ({}));
vi.mock("@tutly/storage", () => ({}));

const at = (id: string, title: string, number: number | null) => ({
  id,
  title,
  number,
});

const same = (
  sources: ReturnType<typeof at>[],
  existing: ReturnType<typeof at>[],
) =>
  Object.fromEntries(
    [...findSameAssignments(sources, existing)].map(([id, other]) => [
      id,
      other.id,
    ]),
  );

describe("the same assignment in another course", () => {
  it("has the same title in the class with the same number", () => {
    expect(
      same(
        [at("a", "Homework", 1), at("b", "Homework", 2)],
        [at("x", " homework ", 2)],
      ),
    ).toEqual({ b: "x" });
  });

  it("may be in another class when the title is clear", () => {
    expect(
      same([at("a", "Weather app", 21)], [at("x", "Weather app", null)]),
    ).toEqual({ a: "x" });
    expect(
      same(
        [at("a", "Homework", 1), at("b", "Homework", 2)],
        [at("x", "Homework", 7)],
      ),
    ).toEqual({});
  });

  it("counts for one source only", () => {
    expect(
      same(
        [at("a", "Homework", 1), at("b", "Homework", 1)],
        [at("x", "Homework", 1)],
      ),
    ).toEqual({ a: "x" });
  });
});
