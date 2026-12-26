import { describe, expect, it } from "vitest";

import { plainText, readBlocks } from "./question-text";

describe("the text of a question", () => {
  it("has sentences, code with its spaces, and lists", () => {
    expect(
      readBlocks(
        "What does it print?\n```py\nif x:\n    y()\n```\nTwo hints:\n- one\n- two",
      ),
    ).toEqual([
      {
        type: "lines",
        lines: [[{ type: "text", text: "What does it print?" }]],
      },
      { type: "code", text: "if x:\n    y()" },
      { type: "lines", lines: [[{ type: "text", text: "Two hints:" }]] },
      {
        type: "list",
        items: [
          [{ type: "text", text: "one" }],
          [{ type: "text", text: "two" }],
        ],
      },
    ]);
  });

  it("finds bold words, code, formulas and pictures, but no HTML", () => {
    const [block] = readBlocks(
      "**Big** `x_1` is $x^2$ for $5 and $6 <b>no</b> ![a tree](https://x.test/a.png)",
    );
    expect(block).toEqual({
      type: "lines",
      lines: [
        [
          { type: "bold", text: "Big" },
          { type: "text", text: " " },
          { type: "code", text: "x_1" },
          { type: "text", text: " is " },
          { type: "formula", text: "x^2", isBlock: false },
          { type: "text", text: " for $5 and $6 <b>no</b> " },
          { type: "image", alt: "a tree", src: "https://x.test/a.png" },
        ],
      ],
    });
  });

  it("numbers its blanks, except those in code", () => {
    const blocks = readBlocks(
      "A ___ is ____.\n```\nfor ___ in x\n```\nEnd ___",
      true,
    );
    const blanks = blocks.flatMap((block) =>
      block.type === "lines"
        ? block.lines
            .flat()
            .flatMap((part) => (part.type === "blank" ? part.index : []))
        : [],
    );
    expect(blanks).toEqual([0, 1, 2]);
    expect(blocks[1]).toEqual({ type: "code", text: "for ___ in x" });
  });

  it("is one plain line in a list of questions", () => {
    expect(plainText("**Which** `key` fills ______?\n```\nx\n```\n- a")).toBe(
      "Which key fills __? a",
    );
  });

  it("survives what is not closed", () => {
    expect(readBlocks("```\nopen")).toEqual([{ type: "code", text: "open" }]);
    expect(readBlocks("a * b ** c ` d $ e")).toEqual([
      {
        type: "lines",
        lines: [[{ type: "text", text: "a * b ** c ` d $ e" }]],
      },
    ]);
  });
});
