import { describe, expect, it } from "vitest";

import type { SqlTable } from ".";
import {
  ANSWER_MARK,
  isLanguage,
  judge,
  judgeTable,
  LANGUAGE_IDS,
  limitsFor,
} from ".";

const isRight = (...input: Parameters<typeof judge>) => judge(...input).isRight;

describe("comparing an output", () => {
  it("forgives spaces and empty lines at the end, not at the start", () => {
    expect(isRight("1 2 \r\n3\n\n", "1 2\n3")).toBe(true);
    expect(isRight("  *\n ***\n", "  *\n ***")).toBe(true);
    expect(isRight("*\n***\n", "  *\n ***")).toBe(false);
    expect(isRight("", "\n")).toBe(true);
  });

  it("compares everything when asked to", () => {
    expect(isRight("a \n", "a\n", { by: "exact" })).toBe(false);
    expect(isRight("a\n", "a", { by: "exact" })).toBe(false);
    expect(isRight("a\n", "a\n", { by: "exact" })).toBe(true);
  });

  it("compares only the words when asked to", () => {
    const words = { by: "words" } as const;
    expect(isRight("1  2\n\n3", "1 2 3", words)).toBe(true);
    expect(isRight("12 3", "1 2 3", words)).toBe(false);
  });

  it("points at the first difference", () => {
    expect(judge("10\n24 30\n", "10\n25 30\n").difference).toEqual({
      answer: { line: 2, column: 2 },
      expected: { line: 2, column: 2 },
    });
    expect(judge("10\n", "10\n20\n").difference).toEqual({
      answer: { line: 2, column: 1 },
      expected: { line: 2, column: 1 },
    });
    expect(judge("a\nb x", "a b c", { by: "words" }).difference).toEqual({
      answer: { line: 2, column: 3 },
      expected: { line: 1, column: 5 },
    });
  });

  it("lets numbers be a little off", () => {
    const near = { by: "lines", tolerance: 1e-6 } as const;
    expect(isRight("Area: 3.1415927", "Area: 3.1415926", near)).toBe(true);
    expect(isRight("[0.50, 2]", "[0.5, 2.0]", near)).toBe(true);
    expect(isRight("Area: 3.15", "Area: 3.14", near)).toBe(false);
    expect(isRight("Size: 3.14", "Area: 3.14", near)).toBe(false);
    expect(isRight("1 2 3", "1 2", near)).toBe(false);
    expect(judge("a 1.5 b", "a 1.6 b", near).difference?.answer).toEqual({
      line: 1,
      column: 3,
    });
  });

  it("never treats two whole numbers as nearly the same", () => {
    expect(
      isRight("9876543210", "9876543211", { by: "lines", tolerance: 1e-6 }),
    ).toBe(false);
  });

  it("takes lines in any order, each as often as expected", () => {
    const any = { by: "lines", anyOrder: true } as const;
    expect(isRight("b\na\n", "a\nb", any)).toBe(true);
    expect(isRight("a\na", "a\nb", any)).toBe(false);
    expect(judge("b\nx\na", "a\nb\nc", any).difference).toEqual({
      answer: { line: 2, column: 1 },
      expected: { line: 3, column: 1 },
    });
    expect(isRight("[[3],[1,2]]", "[[1,2],[3]]", any)).toBe(true);
    expect(isRight("[[2,1],[3]]", "[[1,2],[3]]", any)).toBe(false);
    expect(isRight("2.0000001\n1", "1\n2", { ...any, tolerance: 1e-6 })).toBe(
      true,
    );
  });

  it("answers quickly for a large wrong output", () => {
    const lines = (from: number) =>
      Array.from({ length: 60_000 }, (_, i) => `${i + from}.5`).join("\n");
    const start = performance.now();
    expect(
      isRight(lines(0), lines(100_000), {
        by: "lines",
        anyOrder: true,
        tolerance: 1e-6,
      }),
    ).toBe(false);
    expect(performance.now() - start).toBeLessThan(5000);
  });
});

describe("the mark before an answer", () => {
  it("separates what was printed on the way", () => {
    expect(judge(`i = 1\ni = 2\n${ANSWER_MARK}[0,1]\n`, "[0,1]")).toEqual({
      isRight: true,
      answer: "[0,1]\n",
      printed: "i = 1\ni = 2\n",
    });
  });

  it("does not help a student who prints it", () => {
    const stdout = `${ANSWER_MARK}[0,1]\n${ANSWER_MARK}[9]\n`;
    expect(judge(stdout, "[0,1]")).toMatchObject({
      isRight: false,
      answer: "[9]\n",
    });
  });
});

describe("comparing tables", () => {
  const table = (...rows: SqlTable["rows"]): SqlTable => ({
    columns: rows[0]?.map((_, i) => `c${i}`) ?? [],
    rows,
  });

  it("looks at values, not at the names of columns", () => {
    const answer = { columns: ["n"], rows: [["Asha"]] };
    const expected = { columns: ["name"], rows: [["Asha"]] };
    expect(judgeTable(answer, expected)).toBe(true);
  });

  it("minds the order unless told otherwise", () => {
    const [a, b] = [table(["A", 1], ["B", 2]), table(["B", 2], ["A", 1])];
    expect(judgeTable(a, b)).toBe(false);
    expect(judgeTable(a, b, { anyOrder: true })).toBe(true);
  });

  it("tells values apart that only look alike", () => {
    expect(judgeTable(table([null]), table(["NULL"]))).toBe(false);
    expect(judgeTable(table(["a b"]), table(["a", "b"]))).toBe(false);
    expect(judgeTable(table(['a" "b', ""]), table(["a", "b"]))).toBe(false);
    expect(judgeTable(table([9876543210]), table([9876543211]))).toBe(false);
  });

  it("does not trip over the last digits of an average", () => {
    expect(judgeTable(table([0.1 + 0.2]), table([0.3]))).toBe(true);
  });
});

describe("languages", () => {
  it("gives slower ones more time, up to a limit", () => {
    expect(limitsFor("c").timeMs).toBe(2000);
    expect(limitsFor("java").timeMs).toBe(4000);
    expect(limitsFor("c", { seconds: 60 }).timeMs).toBe(10_000);
    expect(limitsFor("java", { memoryMb: 64 }).memoryMb).toBe(256);
    expect(limitsFor("c", { memoryMb: 9000 }).memoryMb).toBe(512);
  });

  it("knows its own names only", () => {
    expect(LANGUAGE_IDS.every(isLanguage)).toBe(true);
    expect(["cobol", "toString", null].some(isLanguage)).toBe(false);
  });
});
