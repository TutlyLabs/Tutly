import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { readArguments } from "@tutly/utils/code-functions";

import { findExamples, takeExamples } from "./find-examples";
import { readSignature } from "./read-signature";
import { suggestInputs } from "./suggest";
import { pairTests, readSheet, readTestFiles, sheetToSql } from "./test-files";

const find = (text: string) =>
  findExamples(text.split("\n")).map(({ input, expected, note }) => ({
    input,
    expected,
    ...(note && { note }),
  }));

describe("examples in a pasted text", () => {
  it("finds them in the usual ways of writing", () => {
    expect(
      find(`Print the sum.

Input
The first line is n.
Output
One number.

Sample Input 1
3
1 2 3

Sample Output 1
6

Sample Input 2:
1
5
Sample Output 2:
5
Explanation: only one number.

Constraints
n < 100`),
    ).toEqual([
      { input: "3\n1 2 3", expected: "6" },
      { input: "1\n5", expected: "5", note: "only one number." },
    ]);
  });

  it("finds one with its output on the same line", () => {
    expect(
      find("Find it.\n\nExample\n7\n21 23 23 26 24 25 22\nOutput: 4"),
    ).toEqual([{ input: "7\n21 23 23 26 24 25 22", expected: "4" }]);
  });

  it("gives every named value a line of its own", () => {
    expect(
      find(`Example 1:

Input: nums = [2,7,11,15], target = 9
Output: [0,1]
Explanation: Because nums[0] + nums[1] == 9.

Example 2:

Input: nums = [3,3], target = 6
Output: [0,1]`),
    ).toEqual([
      {
        input: "nums = [2,7,11,15]\ntarget = 9",
        expected: "[0,1]",
        note: "Because nums[0] + nums[1] == 9.",
      },
      { input: "nums = [3,3]\ntarget = 6", expected: "[0,1]" },
    ]);
  });

  it("takes the description of input and output for what it is", () => {
    expect(
      find("Input\nThe first line is n.\n\nOutput\nPrint the answer."),
    ).toEqual([]);
    expect(find("For example, 5 is prime.\nInput: a number")).toEqual([]);
    expect(find("Example\nno output here")).toEqual([]);
  });

  it("takes them out of the text, but nothing else", () => {
    const p = (text: string) => ({
      type: "paragraph",
      content: [{ type: "text", text }],
    });
    const doc = {
      type: "doc",
      content: [
        p("Add two numbers."),
        p("Sample input"),
        { type: "codeBlock", content: [{ type: "text", text: "1 2" }] },
        p("Sample output"),
        p("3"),
        p("Constraints: small"),
      ],
    };
    const { examples, rest } = takeExamples(doc);
    expect(examples).toMatchObject([{ input: "1 2", expected: "3" }]);
    expect(rest.content).toEqual([
      p("Add two numbers."),
      p("Constraints: small"),
    ]);
  });
});

describe("suggested inputs", () => {
  const names = (list: { name: string }[]) => list.map(({ name }) => name);

  it("keeps the shape of a count and its numbers", () => {
    const list = suggestInputs(null, ["4\n3 9 1 7\n"]);
    expect(names(list)).toEqual([
      "Nothing",
      "One number",
      "All the same",
      "Always falling",
      "Below zero",
      "1,00,000 numbers",
    ]);
    for (const { input } of list.slice(1)) {
      const [count, numbers = ""] = input.split("\n");
      expect(numbers.split(" ")).toHaveLength(Number(count));
    }
    expect(suggestInputs(null, ["4\n3 9 1 7"]).at(-1)).toEqual(list.at(-1));
  });

  it("leaves out what is there already", () => {
    expect(names(suggestInputs(null, ["5 6", "0 0"]))).toEqual([
      "One",
      "Below zero",
      "Very large",
    ]);
    expect(suggestInputs(null, [])).toEqual([]);
    expect(suggestInputs(null, ["3\na b\nc d\n1 2"])).toEqual([]);
  });

  it("fits the types of a function", () => {
    const signature = {
      name: "twoSum",
      params: [
        { name: "nums", type: "int[]" as const },
        { name: "word", type: "string" as const },
      ],
      returns: "int" as const,
    };
    const list = suggestInputs(signature, ['[2,7]\n"ab"']);
    expect(names(list)).toContain("Nothing in it");
    expect(names(list)).toContain("Empty text");
    for (const { input } of list)
      expect(readArguments(signature, input)).toHaveProperty("values");
  });
});

describe("tests from files", () => {
  const pair = (...names: string[]) => {
    const { tests, left } = pairTests(
      names.map((name) => ({ name, text: name })),
    );
    return { pairs: tests.map((t) => [t.input, t.expected]), left };
  };

  it.each([
    [["input0.txt", "output0.txt"], [["input0.txt", "output0.txt"]]],
    [["1.out", "1.in"], [["1.in", "1.out"]]],
    [["a.in", "a.out"], [["a.in", "a.out"]]],
    [["01.txt", "01.ans"], [["01.txt", "01.ans"]]],
    [
      ["t/case-2/in.txt", "t/case-2/out.txt"],
      [["t/case-2/in.txt", "t/case-2/out.txt"]],
    ],
    [
      ["sample_input_3.txt", "sample_output_03.txt"],
      [["sample_input_3.txt", "sample_output_03.txt"]],
    ],
    [
      ["input/input05.txt", "output/output05.txt"],
      [["input/input05.txt", "output/output05.txt"]],
    ],
  ])("pairs %j", (names, pairs) => {
    expect(pair(...names)).toEqual({ pairs, left: [] });
  });

  it("sorts them by number and names what is left over", () => {
    const { pairs, left } = pair(
      "in10.txt",
      "out10.txt",
      "in2.txt",
      "out2.txt",
      "readme.txt",
      "in3.txt",
    );
    expect(pairs.map(([input]) => input)).toEqual(["in2.txt", "in10.txt"]);
    expect(left.sort()).toEqual(["in3.txt", "readme.txt"]);
  });

  it("reads a zip, without what a Mac adds", async () => {
    const zip = zipSync({
      "tests/1.in": strToU8("\uFEFF1 2"),
      "tests/1.out": strToU8("3"),
      "__MACOSX/tests/._1.in": strToU8("junk"),
      "tests/.DS_Store": strToU8("junk"),
    });
    const { tests, left } = await readTestFiles([
      new File([zip as Uint8Array<ArrayBuffer>], "tests.zip"),
    ]);
    expect(tests).toMatchObject([{ input: "1 2", expected: "3" }]);
    expect(left).toEqual([]);
  });

  it("refuses a zip that is far larger inside", async () => {
    const zip = zipSync({ "1.in": new Uint8Array(7 * 1024 * 1024) });
    await expect(
      readTestFiles([new File([zip as Uint8Array<ArrayBuffer>], "tests.zip")]),
    ).rejects.toThrow("larger than 6 MB");
  });

  it("reads rows that were copied from a sheet", () => {
    expect(readSheet('"3\n1 2 3"\t6\n"say ""hi"""\t2\n')).toEqual([
      { input: "3\n1 2 3", expected: "6" },
      { input: 'say "hi"', expected: "2" },
    ]);
    expect(readSheet("1 2\n3 4")).toBeNull();
    expect(readSheet("a\tb\nonly one")).toBeNull();
  });
});

describe("rows of a sheet as a table", () => {
  it("names columns, finds their types and leaves empty cells empty", () => {
    const sql = sheetToSql(
      "Roll No\tName\tMarks %\t2nd try\n1\tO'Neil\t91.5\t\n2\tAsha\t80\t7\n",
      "table_1",
    );
    expect(sql).toBe(
      "CREATE TABLE table_1 (roll_no INT, name TEXT, marks REAL, c2nd_try INT);\n" +
        "INSERT INTO table_1 VALUES\n  (1, 'O''Neil', 91.5, NULL),\n  (2, 'Asha', 80, 7);",
    );
    expect(sheetToSql("only\thead", "t")).toBeNull();
    expect(sheetToSql("CREATE TABLE a (x)", "t")).toBeNull();
  });
});

describe("the function a teacher wrote", () => {
  const twoSum = {
    name: "twoSum",
    params: [
      { name: "nums", type: "int[]" },
      { name: "target", type: "int" },
    ],
    returns: "int[]",
  };

  it.each([
    [
      "python",
      "from typing import List\ndef twoSum(nums: List[int], target: int = 0) -> List[int]:\n  pass",
    ],
    [
      "java",
      "class Solution {\n  public int[] twoSum(int[] nums, int target) {\n    return nums; } }",
    ],
    [
      "cpp",
      "vector<int> twoSum(vector<int>& nums, int target) {\n  return nums;\n}",
    ],
    ["go", "package main\nfunc twoSum(nums []int, target int) []int {\n}"],
  ] as const)("is read from %s", (language, code) => {
    expect(readSignature(language, code)).toEqual(twoSum);
  });

  it("knows lists of lists, short Go and functions that return nothing", () => {
    expect(
      readSignature("cpp", "void turn(vector<vector<string>>& grid) {}"),
    ).toEqual({
      name: "turn",
      params: [{ name: "grid", type: "string[][]" }],
      returns: null,
    });
    expect(readSignature("go", "func add(a, b float64) float64 {")).toEqual({
      name: "add",
      params: [
        { name: "a", type: "double" },
        { name: "b", type: "double" },
      ],
      returns: "double",
    });
  });

  it("says nothing when it is not sure", () => {
    expect(readSignature("python", "def f(x):\n  pass")).toBeNull();
    expect(readSignature("java", "void main(String[] args) {}")).toBeNull();
    expect(readSignature("javascript", "function f(x) {}")).toBeNull();
  });
});
