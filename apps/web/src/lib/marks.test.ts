import { describe, expect, it } from "vitest";

import { marksToSave, markText, typedMark } from "./marks";

const zero = [{ category: "OTHER", score: 0 }];
const seven = [
  { category: "TESTS", score: 3 },
  { category: "OTHER", score: 7 },
];

describe("markText", () => {
  it("shows a stored zero and leaves unmarked work empty", () => {
    expect(markText(zero)).toBe("0");
    expect(markText(seven)).toBe("7");
    expect(markText([{ category: "TESTS", score: 3 }])).toBe("");
    expect(markText(undefined)).toBe("");
  });
});

describe("typedMark", () => {
  it.each([
    ["", ""],
    ["0", "0"],
    ["05", "5"],
    ["10", "10"],
  ])("takes %j", (text, next) => expect(typedMark(text)).toBe(next));

  it.each(["11", "-1", "1.5", "1e1", "x"])("ignores %j", (text) =>
    expect(typedMark(text)).toBeNull(),
  );
});

describe("marksToSave", () => {
  it("saves a zero", () => {
    expect(marksToSave("0", [])).toEqual([{ category: "OTHER", score: 0 }]);
    expect(marksToSave("0", seven)).toEqual([{ category: "OTHER", score: 0 }]);
  });

  it("keeps unmarked work unmarked when the field is empty", () => {
    expect(marksToSave("", [])).toEqual([]);
    expect(marksToSave("", undefined)).toEqual([]);
  });

  it("removes a stored mark when the field was cleared", () => {
    expect(marksToSave("", seven)).toEqual([
      { category: "OTHER", score: null },
    ]);
    expect(marksToSave("", zero)).toEqual([{ category: "OTHER", score: null }]);
  });
});
