import { describe, expect, it } from "vitest";

import type { CodeResult, SqlTable } from "@tutly/utils/code-run";

import { compareLines, foldSame } from "./compare-lines";
import { crashWords, explain, marksOf } from "./explain";
import {
  cellsThatDiffer,
  inSentence,
  nearMiss,
  passWords,
  secondsWords,
  tableDifference,
  waitWords,
} from "./words";

it("shows only what changed in long code, with three lines around it", () => {
  const code = Array.from({ length: 30 }, (_, index) => `line ${index}`);
  const changed = code.map((line, index) => (index === 15 ? "new" : line));
  const folded = foldSame(compareLines(code.join("\n"), changed.join("\n")));
  expect(folded.map((line) => ("text" in line ? line.text : line))).toEqual([
    { kind: "gap", count: 12 },
    "line 12",
    "line 13",
    "line 14",
    "line 15",
    "new",
    "line 16",
    "line 17",
    "line 18",
    { kind: "gap", count: 11 },
  ]);
  const short = compareLines("a\nb\nc\nd\ne", "a\nb\nc\nd\nnew");
  expect(foldSame(short)).toEqual(short);
});

it("finds the cells of a row that differ, unless it is another row", () => {
  expect(cellsThatDiffer(["Asha", 3, null], ["Asha", "3", 0])).toEqual(
    new Set([2]),
  );
  expect(cellsThatDiffer(["Asha", 3], ["Bilal", 4])).toBeNull();
  expect(cellsThatDiffer(["Asha", 3], ["Asha"])).toBeNull();
  expect(cellsThatDiffer(["Asha", 3], undefined)).toBeNull();
});

describe("what stands above a result", () => {
  it("counts tests in words", () => {
    expect(passWords(2, 3)).toBe("2 of 3 tests pass");
    expect(passWords(3, 3)).toBe("All 3 tests pass");
    expect(passWords(1, 1)).toBe("The test passes");
  });

  it("tells a place while it means something, then a time", () => {
    expect(waitWords(null)).toBe("Waiting");
    expect(waitWords(0)).toBe("You are next");
    expect(waitWords(5)).toBe("5 before you");
    expect(waitWords(10)).toBe("About a minute");
    expect(waitWords(60)).toBe("About 5 minutes");
  });

  it("never says that something took no time", () => {
    expect(secondsWords(3)).toBe("0.01 s");
    expect(secondsWords(1234)).toBe("1.23 s");
  });
});

describe("an answer that is nearly right", () => {
  it.each([
    ["", "4", "It printed nothing"],
    ["1 2\n3", "1 2 3", "Right, except for the spaces and line breaks"],
    ["yes", "YES", "Right, except for capital letters"],
    ["b\na", "a\nb", "The right lines, in the wrong order"],
    ["Enter n:\n4", "4", "The answer is right, but more is printed before it"],
    ["5", "4", null],
  ])("%j for %j", (answer, expected, words) => {
    expect(nearMiss(answer, expected)).toBe(words);
  });
});

describe("two tables", () => {
  const table = (columns: string[], ...rows: SqlTable["rows"]) => ({
    columns,
    rows,
  });
  const expected = table(["n"], ["a"], ["b"]);

  it.each<[SqlTable, string]>([
    [table([]), "The query gives no table"],
    [table(["n", "m"], ["a", 1]), "It should have 1 column, it has 2"],
    [table(["n"], ["a"]), "It should have 2 rows, it has 1"],
    [table(["n"], ["b"], ["a"]), "The right rows, in the wrong order"],
    [table(["n"], ["a"], ["c"]), "One row is different"],
  ])("%j", (answer, words) => {
    expect(tableDifference(answer, expected).words).toBe(words);
  });

  it("marks the rows that differ", () => {
    const { marked } = tableDifference(table(["n"], ["a"], ["c"]), expected);
    expect([...marked.answer]).toEqual([1]);
    expect([...marked.expected]).toEqual([1]);
  });
});

describe("mistakes in our words", () => {
  it("knows the common ones, and keeps the others as they are", () => {
    expect(explain("python", "SyntaxError: expected ':'").short).toBe(
      "A colon is missing at the end",
    );
    expect(explain("c", "'total' undeclared (first use)").short).toBe(
      "total is not declared",
    );
    expect(explain("go", "declared and not used: x").short).toBe(
      "x is never used",
    );
    expect(explain("sql", "no such column: nam").short).toBe(
      "There is no column nam",
    );
    expect(explain("java", "error 4711\nmore").short).toBe("error 4711");
  });

  it("puts them into a sentence without touching names", () => {
    expect(inSentence("A colon is missing")).toBe("a colon is missing");
    expect(inSentence("Total is not declared")).toBe("total is not declared");
    expect(inSentence("N1 has no value yet")).toBe("N1 has no value yet");
  });

  const result = (changes: Partial<CodeResult>): CodeResult => ({
    status: "DONE",
    results: [],
    ...changes,
  });

  it("marks only lines of the student's own file", () => {
    const note = { line: 3, message: "expected ';'", isError: true };
    const failed = result({
      status: "DID_NOT_COMPILE",
      compile: {
        output: "",
        notes: [
          { ...note, file: "solution.c" },
          { ...note, file: "main.c", line: 90 },
        ],
      },
    });
    expect(marksOf("c", "solution.c", failed)).toMatchObject([
      { line: 3, short: "A semicolon is missing" },
    ]);
  });

  it("marks where it crashed, not a warning of a run that passed", () => {
    const warned = result({
      compile: {
        output: "",
        notes: [{ file: "main.c", line: 1, message: "unused", isError: false }],
      },
    });
    expect(marksOf("c", "main.c", warned)).toEqual([]);
    const crashed = result({
      results: [
        {
          id: "1",
          outcome: "CRASHED",
          place: { file: "main.py", line: 7 },
          stderr: "Traceback\nIndexError: list index out of range\n",
        },
      ],
    });
    expect(marksOf("python", "main.py", crashed)).toMatchObject([
      { line: 7, short: "The list is shorter than that" },
    ]);
  });

  it("says something when a program only leaves a number", () => {
    const crash = { id: "1", outcome: "CRASHED" as const };
    expect(crashWords("c", { ...crash, exitCode: 136 })).toBe(
      "It divides by zero.",
    );
    expect(crashWords("c", { ...crash, exitCode: 3 })).toContain("number 3");
    const said = { ...crash, stderr: "here\n" };
    expect(crashWords("c", { ...said, exitCode: 139 })).toContain("memory");
    expect(crashWords("cpp", { ...said, exitCode: 134 })).toBe("here.");
  });

  it("finds the reason in what C++ and Node print", () => {
    const crash = { id: "1", outcome: "CRASHED" as const };
    const cpp = "terminate called\n  what():  vector::_M_range_check: __n";
    expect(
      crashWords("cpp", { ...crash, exitCode: 134, stderr: cpp }),
    ).toContain("past the end");
    const node =
      "main.js:1\n\nError: ENOENT: no file\n    at main.js:1 {\n  errno: -2\n}\n";
    expect(crashWords("javascript", { ...crash, stderr: node })).toBe(
      "ENOENT: no file.",
    );
  });

  it("knows the semicolon that is missing one line above", () => {
    const message = "expected ',' or ';' before 'printf'";
    expect(explain("c", message)).toMatchObject({
      short: "A semicolon is missing before this",
    });
  });
});

describe("two hand-ins", () => {
  it("shows what was taken out and added", () => {
    expect(
      compareLines("a\nb\nc\nd\n", "a\nx\nc\nd\ne\n").map(
        ({ kind, text }) => `${kind} ${text}`,
      ),
    ).toEqual(["same a", "gone b", "new x", "same c", "same d", "new e"]);
    expect(compareLines("a", "a").every(({ kind }) => kind === "same")).toBe(
      true,
    );
  });
});
