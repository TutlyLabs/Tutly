import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Signature, ValueType } from ".";
import type { ProgramLanguage } from "../code-run";
import {
  functionFiles,
  functionStarter,
  isUsableName,
  problemOf,
  programStarter,
  readArguments,
  readValue,
  toStdin,
  writeValue,
} from ".";
import { judge, LANGUAGES } from "../code-run";

const twoSum: Signature = {
  name: "twoSum",
  params: [
    { name: "nums", type: "int[]" },
    { name: "target", type: "int" },
  ],
  returns: "int[]",
};

describe("what a teacher types", () => {
  it("reads one value per line, with or without its name", () => {
    expect(readArguments(twoSum, "nums = [2, 7]\ntarget=9\n")).toEqual({
      values: [[2, 7], 9],
    });
    expect(readArguments(twoSum, "[2,7]\r\n9")).toEqual({
      values: [[2, 7], 9],
    });
  });

  it("says which value is wrong, in words", () => {
    expect(readArguments(twoSum, "[2, 7.5]\n9")).toEqual({
      param: "nums",
      problem: "This has to be a list of whole numbers.",
    });
    expect(readArguments(twoSum, "[2]")).toEqual({
      param: "target",
      problem: "This has to be a whole number.",
    });
  });

  it("takes a text without quotes, also when it looks like a number", () => {
    expect(readValue("hello world", "string")).toEqual({
      value: "hello world",
    });
    expect(readValue("007", "string")).toEqual({ value: "007" });
    expect(readValue("12", "string")).toEqual({ value: "12" });
    expect(readValue('"a\\nb"', "string")).toEqual({ value: "a\nb" });
    expect(readValue('"open', "string")).toHaveProperty("problem");
  });

  it("knows the limits of whole numbers", () => {
    expect(readValue("2147483648", "int")).toHaveProperty("problem");
    expect(readValue("2147483648", "long")).toEqual({ value: 2147483648 });
    expect(readValue("9007199254740993", "long")).toHaveProperty("problem");
  });

  it("refuses names that a language cannot use", () => {
    expect(["twoSum", "n1"].every(isUsableName)).toBe(true);
    expect(
      ["range", "class", "func", "2nd", "two sum", "tutlyX", ""].some(
        isUsableName,
      ),
    ).toBe(false);
    expect(problemOf(twoSum)).toBeNull();
    expect(problemOf({ ...twoSum, name: "target" })).not.toBeNull();
    expect(
      problemOf({
        name: "wait",
        params: [{ name: "seconds", type: "int" }],
        returns: null,
      }),
    ).not.toBeNull();
  });
});

const run = (command: string, args: string[], cwd: string, input = "") =>
  spawnSync(command, args, { cwd, input, encoding: "utf8", timeout: 60_000 });

const TOOLS: Record<
  ProgramLanguage,
  { check: [string, ...string[]]; build?: string[][]; start: string[] }
> = {
  c: {
    check: ["gcc", "--version"],
    build: [["gcc", "-w", "-o", "main", "main.c", "-lm"]],
    start: ["./main"],
  },
  cpp: {
    check: ["g++", "--version"],
    build: [["g++", "-w", "-std=c++17", "-o", "main", "main.cpp"]],
    start: ["./main"],
  },
  java: {
    check: ["javac", "-version"],
    build: [["javac", "Main.java", "Solution.java"]],
    start: ["java", "-cp", ".", "Main"],
  },
  python: { check: ["python3", "--version"], start: ["python3", "main.py"] },
  javascript: { check: ["node", "--version"], start: ["node", "main.js"] },
  go: {
    check: ["go", "version"],
    build: [["go", "build", "-o", "main", "main.go", "solution.go"]],
    start: ["./main"],
  },
};

const VALUES: [ValueType, unknown][] = [
  ["int", -2147483648],
  ["long", 9007199254740991],
  ["double", -0.1],
  ["bool", true],
  ["string", 'Größe "1" \\ नमस्ते\n\tend'],
  ["int[]", [3, -1, 0]],
  ["long[]", [4000000000]],
  ["double[]", [0.5, 1e21, 2]],
  ["bool[]", [true, false]],
  ["string[]", ["", "a b", "☕"]],
  ["int[][]", [[1, 2], [], [3]]],
  ["double[][]", [[1.25]]],
  ["bool[][]", [[false]]],
  ["string[][]", [["x", ""], ["y z"]]],
  ["long[][]", []],
];

/** Every value goes in and comes back out, so one build covers all types. */
const everything: Signature = {
  name: "keep",
  params: VALUES.map(([type], index) => ({ name: `p${index}`, type })),
  returns: "string[][]",
};

const isThere = (language: ProgramLanguage) => {
  const [command, ...args] = TOOLS[language].check;
  return run(command, args, tmpdir()).status === 0;
};

let folder: string;
beforeAll(() => {
  folder = mkdtempSync(path.join(tmpdir(), "tutly-code-"));
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

function start(
  language: ProgramLanguage,
  files: Record<string, string>,
  input: string,
) {
  const cwd = mkdtempSync(path.join(folder, `${language}-`));
  for (const [name, text] of Object.entries(files))
    writeFileSync(path.join(cwd, name), text);
  const { build = [], start } = TOOLS[language];
  for (const [command, ...args] of build) {
    const built = run(command!, args, cwd);
    if (built.status !== 0) throw new Error(built.stderr);
  }
  const result = run(start[0]!, start.slice(1), cwd, input);
  if (result.status !== 0) throw new Error(result.stderr);
  return result.stdout;
}

const rowsBody = VALUES.findIndex(([type]) => type === "string[][]");

/** Prints something, then gives back the last list of lists of texts. */
const KEEP: Record<ProgramLanguage, string> = {
  c: `printf("on the way\\n"); *returnSize = p${rowsBody}Size; *returnColumnSizes = p${rowsBody}ColSize; return p${rowsBody};`,
  cpp: `cout << "on the way" << endl; return p${rowsBody};`,
  java: `System.out.println("on the way"); return p${rowsBody};`,
  python: `print("on the way"); return p${rowsBody}`,
  javascript: `console.log("on the way"); return p${rowsBody};`,
  go: `print(""); return p${rowsBody}`,
};

const giveBack = (type: ValueType): Record<ProgramLanguage, string> => ({
  c: type.endsWith("[][]")
    ? "*returnSize = pSize; *returnColumnSizes = pColSize; return p;"
    : type.endsWith("[]")
      ? "*returnSize = pSize; return p;"
      : "return p;",
  cpp: "return p;",
  java: "return p;",
  python: "return p",
  javascript: "return p;",
  go: "return p",
});

const REVERSE: Record<ProgramLanguage, string> = {
  c: "int first = nums[0]; nums[0] = nums[numsSize - 1]; nums[numsSize - 1] = first;",
  cpp: "reverse(nums.begin(), nums.end());",
  java: "int first = nums[0]; nums[0] = nums[1]; nums[1] = first;",
  python: "nums.reverse()",
  javascript: "nums.reverse();",
  go: "nums[0], nums[1] = nums[1], nums[0]",
};

describe.each(Object.keys(TOOLS) as ProgramLanguage[])("%s", (language) => {
  const here = isThere(language);

  it.runIf(here)(
    "reads every type",
    () => {
      const stdout = start(
        language,
        functionFiles(
          language,
          everything,
          functionStarter(language, everything, KEEP[language]),
        ),
        toStdin(VALUES.map(([, value]) => value)),
      );
      const { isRight, answer, printed } = judge(
        stdout,
        writeValue(VALUES[rowsBody]![1]),
      );
      expect({ isRight, answer }).toMatchObject({ isRight: true });
      if (language !== "go") expect(printed).toBe("on the way\n");
    },
    90_000,
  );

  it.runIf(here)(
    "changes a list in place",
    () => {
      const signature: Signature = {
        name: "turnAround",
        params: [{ name: "nums", type: "int[]" }],
        returns: null,
      };
      const code = functionStarter(language, signature, REVERSE[language]);
      const files = functionFiles(language, signature, code);
      const stdout = start(language, files, toStdin([[1, 2]]));
      expect(judge(stdout, "[2,1]").isRight).toBe(true);
    },
    90_000,
  );

  it.runIf(here)(
    "gives back what it got",
    () => {
      // Each type is a build of its own, so a compiled language gets a selection.
      const some = ["long", "double[]", "string", "bool[][]"];
      const values = TOOLS[language].build
        ? VALUES.filter(([type]) => some.includes(type))
        : VALUES;
      for (const [type, value] of values) {
        const signature: Signature = {
          name: "same",
          params: [{ name: "p", type }],
          returns: type,
        };
        const code = functionStarter(
          language,
          signature,
          giveBack(type)[language],
        );
        const files = functionFiles(language, signature, code);
        const stdout = start(language, files, toStdin([value]));
        expect(
          judge(stdout, writeValue(value), { by: "lines", tolerance: 1e-9 }),
        ).toMatchObject({ isRight: true });
      }
    },
    90_000,
  );

  it.runIf(here)(
    "starts with a program that runs",
    () => {
      const { mainFile } = LANGUAGES[language];
      const files: Record<string, string> = {
        [mainFile]: programStarter(language),
      };
      if (language === "java") files["Solution.java"] = "class Solution {}";
      if (language === "go") files["solution.go"] = "package main\n";
      expect(start(language, files, "1 2\n").trim()).toBe("");
    },
    90_000,
  );
});
