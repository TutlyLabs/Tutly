import { describe, expect, it } from "vitest";

import { byLevel, isWanted, nextOf, topicsOf, type Exercise } from "./practice";

const day = (number: number) => new Date(Date.UTC(2026, 11, number));

const exercise = (id: string, changes: Partial<Exercise> = {}): Exercise => ({
  id,
  title: id,
  kind: "PROGRAM",
  course: { id: "c1", title: "Batch-1" },
  topics: ["Lists"],
  difficulty: "EASY",
  passed: null,
  total: null,
  isSolved: false,
  handedInAt: null,
  savedAt: null,
  tried: 0,
  solved: 0,
  ...changes,
});
const solved = (at: number) => ({ isSolved: true, handedInAt: day(at) });
const ids = (exercises: Exercise[]) => exercises.map(({ id }) => id);

describe("the topics", () => {
  it("keep the order of the teacher, with the easy ones first in each", () => {
    const topics = topicsOf([
      exercise("a", { topics: [] }),
      exercise("b", { difficulty: "HARD" }),
      exercise("c", { topics: ["Trees", "Lists"] }),
      exercise("d", solved(1)),
      exercise("e", { difficulty: null }),
    ]);
    expect(
      topics.map(({ name, exercises, solved }) => [
        name,
        ids(exercises),
        solved,
      ]),
    ).toEqual([
      ["Lists", ["d", "b", "e"], 1],
      ["Trees", ["c"], 0],
      [null, ["a"], 0],
    ]);
  });
});

describe("what to go on with", () => {
  const next = (...exercises: Exercise[]) => nextOf(topicsOf(exercises))?.id;

  it("is the first one for somebody new", () => {
    expect(next(exercise("a"), exercise("b"))).toBe("a");
  });

  it("is what was begun last", () => {
    expect(
      next(
        exercise("a"),
        exercise("b", { savedAt: day(2) }),
        exercise("c", { handedInAt: day(3), passed: 1, total: 4 }),
        exercise("d", solved(1)),
      ),
    ).toBe("c");
  });

  it("is the next one of the topic after one is solved", () => {
    expect(
      next(
        exercise("a"),
        exercise("b", { topics: ["Trees"], ...solved(5) }),
        exercise("c", { topics: ["Trees"] }),
      ),
    ).toBe("c");
    expect(
      next(exercise("a"), exercise("b", { topics: ["Trees"], ...solved(5) })),
    ).toBe("a");
  });

  it("is nothing when all are solved", () => {
    expect(next(exercise("a", solved(1)))).toBeUndefined();
    expect(next()).toBeUndefined();
  });
});

it("finds by name, topic, level and course", () => {
  const all = [
    exercise("Sum of a list"),
    exercise("Deepest leaf", { topics: ["Trees"], difficulty: "HARD" }),
    exercise("Other", { course: { id: "c2", title: "Batch-2" } }),
  ];
  const find = (wanted: Partial<Parameters<typeof isWanted>[0]>) =>
    ids(
      all.filter(
        isWanted({ text: "", level: null, courseId: null, ...wanted }),
      ),
    );
  expect(find({ text: "LIST" })).toEqual(["Sum of a list", "Other"]);
  expect(find({ text: "tree" })).toEqual(["Deepest leaf"]);
  expect(find({ level: "HARD" })).toEqual(["Deepest leaf"]);
  expect(find({ courseId: "c2" })).toEqual(["Other"]);
});

it("counts each level that is there", () => {
  expect(
    byLevel([
      exercise("a", solved(1)),
      exercise("b"),
      exercise("c", { difficulty: "HARD" }),
      exercise("d", { difficulty: null }),
    ]),
  ).toEqual([
    { level: "EASY", solved: 1, total: 2 },
    { level: "HARD", solved: 0, total: 1 },
  ]);
});
