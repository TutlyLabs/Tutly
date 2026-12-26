import { describe, expect, it } from "vitest";

import {
  addItems,
  atIndia,
  closeAt,
  firstNumbers,
  indiaClock,
  missingOf,
  moveOpening,
  moveTo,
  newTest,
  partWords,
  takeOut,
  toSave,
  type Part,
  type TestForm,
} from "./test-form";

const part = (id: string, count: number, more: Partial<Part> = {}): Part => ({
  id,
  items: Array.from({ length: count }, (_, index) => ({
    id: `${id}-${index}`,
    question: `${id}-q${index}`,
    points: 50,
  })),
  ...more,
});
const now = new Date("2026-12-26T12:00:00+05:30");
const ready = (parts: Part[] = [part("a", 2)]): TestForm => {
  const form = newTest(now);
  return { ...form, title: "DBMS", paper: { ...form.paper, parts } };
};

describe("the times of a test", () => {
  it("begins tomorrow at ten, wherever the browser stands", () => {
    const { opensAt, closesAt } = newTest(now);
    expect(opensAt).toEqual(new Date("2026-12-27T10:00:00+05:30"));
    expect(indiaClock(closesAt!)).toBe("11:15");
  });

  it("keeps its length when it moves", () => {
    const opensAt = atIndia("2026-12-28", "10:00");
    const closesAt = atIndia("2026-12-28", "11:15");
    const to = atIndia("2026-12-30", "14:00");
    expect(moveOpening({ opensAt, closesAt }, to)).toEqual({
      opensAt: to,
      closesAt: atIndia("2026-12-30", "15:15"),
    });
  });

  it("closes on the next day when the time is earlier than the start", () => {
    const opensAt = atIndia("2026-12-28", "22:00");
    const closesAt = atIndia("2026-12-28", "23:00");
    expect(closeAt({ opensAt, closesAt }, "01:00")).toEqual(
      atIndia("2026-12-29", "01:00"),
    );
    expect(closeAt({ opensAt, closesAt }, "23:30")).toEqual(
      atIndia("2026-12-28", "23:30"),
    );
  });
});

describe("the questions", () => {
  it("says in words what a part has", () => {
    expect(partWords(part("a", 0))).toBe("No question yet");
    expect(partWords(part("a", 1))).toBe("1 question, half a mark");
    expect(partWords(part("a", 20))).toBe("20 questions, half a mark each");
    expect(partWords(part("a", 14, { pick: 9, wrong: 25 }))).toBe(
      "9 of 14 at random, half a mark each, minus 0.25 if wrong",
    );
    const mixed = part("a", 2);
    mixed.items[0]!.points = 200;
    expect(partWords(mixed)).toBe("2 questions, 2.5 marks");
  });

  it("counts on after a random pick", () => {
    const parts = [part("a", 20), part("b", 14, { pick: 9 }), part("c", 1)];
    expect(firstNumbers(parts)).toEqual([1, 21, 30]);
  });

  it("never has a question twice, and one mark for a random pick", () => {
    const parts = [part("a", 1), part("b", 2, { pick: 1 })];
    const added = addItems(parts, "b", [
      { id: "a-q0", points: 100 },
      { id: "new", points: 100 },
      { id: "new", points: 100 },
      { id: "code", points: 100, isExercise: true },
    ]);
    expect(added[0]).toBe(parts[0]);
    expect(added[1]!.items.slice(2)).toMatchObject([
      { question: "new", points: 50 },
      { exercise: "code", points: 50 },
    ]);
  });

  it("gives a random pick up when no more are left than it takes", () => {
    const [left] = takeOut([part("a", 3, { pick: 2 })], "a-0");
    expect(left).toMatchObject({ pick: undefined });
    expect(left!.items).toHaveLength(2);
  });

  it("moves one place, and never out of the list", () => {
    expect(moveTo(["a", "b", "c"], 2, 1)).toEqual(["a", "c", "b"]);
    expect(moveTo(["a", "b"], 0, -1)).toEqual(["a", "b"]);
  });
});

describe("what is still missing", () => {
  it("is nothing for a test that can be planned", () => {
    expect(missingOf(ready(), now)).toEqual([]);
  });

  it("names each thing once, in plain words", () => {
    const empty = newTest(now);
    expect(missingOf(empty, now)).toEqual(["A name", "A question"]);
    const parts = [part("a", 1), part("b", 0, { title: "SQL" })];
    expect(missingOf(ready(parts), now)).toEqual([
      "A question for the part SQL",
    ]);
    const mixed = part("a", 2, { pick: 1 });
    mixed.items[0]!.points = 100;
    expect(missingOf(ready([mixed]), now)[0]).toContain("same marks");
  });

  it("finds times that cannot work", () => {
    const { opensAt } = newTest(now);
    const at = (minutes: number) =>
      new Date(opensAt!.getTime() + minutes * 60_000);
    const problems = (more: Partial<TestForm>, from = now) =>
      missingOf({ ...ready(), ...more }, from);
    expect(problems({ closesAt: at(30) })[0]).toContain("60 minutes");
    expect(problems({ closesAt: at(30), minutes: null })).toEqual([]);
    expect(problems({ closesAt: at(-5) })).toEqual([
      "A closing time after the start",
    ]);
    expect(problems({}, at(600))).toEqual(["A day that is still to come"]);
  });
});

it("tells students nothing while it is a draft", () => {
  const form = ready();
  const draft = toSave(form, { courseId: "c" }, false);
  expect(draft.opensAt).toBeNull();
  expect(draft.paper.wantedAt).toBe(form.opensAt!.toISOString());
  const planned = toSave(form, { courseId: "c", testId: "t" }, true);
  expect(planned).toMatchObject({ testId: "t", opensAt: form.opensAt });
  expect(planned.paper.wantedAt).toBeUndefined();
});
