import { describe, expect, it } from "vitest";

import type { TestResult } from "@tutly/utils/code-run";

import {
  type Answer,
  compareOf,
  emptyForm,
  type Form,
  newTest,
  rowState,
  stampOf,
  toExercise,
  toTests,
  whatIsMissing,
  withKind,
  withSolution,
} from "./form";

const PROGRAM = "print(int(input()) * 2)";
const FUNCTION = "def twice(n: int) -> int:\n    return n * 2";

const form = (changes: Partial<Form> = {}): Form => ({
  ...emptyForm("course", null),
  title: "Twice",
  text: {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Double it." }] },
    ],
  },
  solution: PROGRAM,
  ...changes,
});

const answered = (
  of: Form,
  input: string,
  result: Partial<TestResult>,
): Answer => ({
  stamp: stampOf(of),
  input,
  result: { id: "0", outcome: "RAN", ...result },
});

describe("what students write", () => {
  it("follows from the solution", () => {
    expect(withSolution(form(), FUNCTION)).toMatchObject({
      kind: "FUNCTION",
      signature: { name: "twice", returns: "int" },
    });
    expect(
      withSolution(form(), `${FUNCTION}\nprint(twice(int(input())))`).kind,
    ).toBe("PROGRAM");
  });

  it("stays as the teacher chose it", () => {
    const chosen = withKind(form(), "PROGRAM");
    expect(withSolution(chosen, FUNCTION).kind).toBe("PROGRAM");
    const sql = withKind(form(), "SQL");
    expect(sql.language).toBe("sql");
    expect(withSolution(sql, "SELECT 1").kind).toBe("SQL");
    expect(withKind(sql, "FUNCTION")).toMatchObject({
      language: "python",
      signature: { name: "solve" },
    });
  });
});

describe("one row", () => {
  const row = newTest({ input: "4" });

  it("waits for the solution, then has its output", () => {
    const now = form({ tests: [row] });
    expect(rowState(now, row, undefined, false)).toEqual({ kind: "open" });
    const answer = answered(now, "4", { stdout: "8\n" });
    expect(rowState(now, row, answer, false)).toEqual({
      kind: "ready",
      output: "8",
    });
    // Another solution, or another input: the old answer says nothing.
    expect(
      rowState({ ...now, solution: "print(1)" }, row, answer, false).kind,
    ).toBe("open");
    expect(rowState(now, { ...row, input: "5" }, answer, false).kind).toBe(
      "open",
    );
  });

  it("says when the solution does not get through", () => {
    const now = form();
    const answer = answered(now, "4", { outcome: "CRASHED" });
    expect(rowState(now, row, answer, false)).toEqual({
      kind: "problem",
      words: "Your solution crashes on this input.",
    });
  });

  it("says when the text and the solution do not agree", () => {
    const now = form();
    const typed = newTest({ input: "4", expected: "9", isTyped: true });
    const answer = answered(now, "4", { stdout: "8\n" });
    expect(rowState(now, typed, answer, false)).toEqual({
      kind: "problem",
      words: "Your solution gives 8.",
      answer: "8",
    });
    const right = { ...typed, expected: "8  " };
    expect(rowState(now, right, answer, false).kind).toBe("ready");
  });

  it("does without a solution when the outputs are written by hand", () => {
    const now = form({ solution: "" });
    const typed = newTest({ input: "4", expected: "8", isTyped: true });
    expect(rowState(now, typed, undefined, false).kind).toBe("ready");
    expect(rowState(now, row, undefined, false).kind).toBe("open");
  });

  it("names a value that does not fit the function", () => {
    const now = withSolution(form(), FUNCTION);
    const wrong = newTest({ input: "four" });
    expect(rowState(now, wrong, undefined, false)).toEqual({
      kind: "problem",
      words: "n: This has to be a whole number.",
    });
  });
});

describe("before publishing", () => {
  const ready = { kind: "ready", output: "8" } as const;
  const tests = [newTest({ input: "4" })];

  it("says what is missing, the first thing first", () => {
    const missing = (changes: Partial<Form>, states = [ready] as never) =>
      whatIsMissing(form({ tests, ...changes }), states, false);
    expect(missing({})).toBeNull();
    expect(missing({ title: " " })).toBe("It needs a name.");
    expect(missing({ text: null })).toBe("Text and solution come first.");
    expect(missing({ solution: "" })).toBe("Text and solution come first.");
    expect(missing({ tests: [] }, [] as never)).toBe("Add a test first.");
    expect(missing({}, [{ kind: "open" }] as never)).toBe(
      "Your solution is still running.",
    );
    expect(missing({}, [ready, { kind: "problem", words: "" }] as never)).toBe(
      "Look at test 2 first.",
    );
    const seen = newTest({ input: "4", isHidden: false });
    const tables =
      "Students need one test they can see. It shows them the tables.";
    expect(missing({ kind: "SQL" })).toBe(tables);
    expect(missing({ kind: "SQL", tests: [seen] })).toBeNull();
    expect(
      missing({ kind: "SQL", tests: [...tests, seen] }, [
        ready,
        { kind: "empty" },
      ] as never),
    ).toBe(tables);
    expect(whatIsMissing(form({ tests }), [ready], true)).toBe(
      "Your solution does not start yet.",
    );
  });

  it("stores the output of the solution, and leaves out empty rows", () => {
    const now = form({
      tests: [newTest({ input: "4", hint: " Think. " }), newTest()],
    });
    expect(toTests(now, [ready, { kind: "empty" }])).toEqual([
      { input: "4", expected: "8", isHidden: true, points: 10, hint: "Think." },
    ]);
  });

  it("stores the values of a function in one way", () => {
    const now = withSolution(
      form({
        tests: [
          newTest({
            input: "nums = [2, 7]\nk=1",
            expected: "[ 7 ]",
            isTyped: true,
          }),
        ],
      }),
      "def f(nums: list[int], k: int) -> list[int]:\n    return nums",
    );
    expect(toTests(now, [{ kind: "ready", output: "[ 7 ]" }])).toMatchObject([
      { input: "[2,7]\n1", expected: "[7]" },
    ]);
  });

  it("minds the order of rows only when the query has one", () => {
    const sql = (solution: string) =>
      compareOf(withKind(form({ solution }), "SQL"));
    expect(sql("SELECT name FROM a").anyOrder).toBe(true);
    expect(sql("SELECT name FROM a\nORDER  BY name").anyOrder).toBeUndefined();
  });

  it("stores only what was changed", () => {
    const exercise = toExercise(form({ topics: "Lists, , Loops" }));
    expect(exercise).toMatchObject({
      languages: ["c", "cpp", "java", "python", "javascript", "go"],
      starters: {},
      seconds: null,
      compare: { by: "lines" },
      topics: ["Lists", "Loops"],
    });
  });
});
