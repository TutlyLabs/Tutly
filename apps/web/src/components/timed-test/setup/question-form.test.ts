import { describe, expect, it } from "vitest";

import type { QuestionContent } from "@tutly/utils/papers";

import { draftOf, emptyDraft, readDraft } from "./question-form";

const FULL: QuestionContent[] = [
  {
    kind: "MULTIPLE_CHOICE",
    text: "Which remove rows?",
    body: {
      options: [
        { id: "a", text: "DELETE" },
        { id: "b", text: "DROP" },
        { id: "c", text: "TRUNCATE" },
      ],
    },
    answer: { right: ["a", "c"], explanation: "DROP removes the table" },
  },
  {
    kind: "BLANKS",
    text: "g is ___ m/s², found by ___",
    body: {},
    answer: {
      blanks: [
        { accepted: ["9.8"], tolerance: 0.1 },
        { accepted: ["Galileo", "Galilei"], matchCase: true },
      ],
    },
  },
  {
    kind: "MATCH",
    text: "Match the joins",
    body: {
      left: [
        { id: "l1", text: "only matching" },
        { id: "l2", text: "all left" },
      ],
      right: [
        { id: "r1", text: "INNER" },
        { id: "r2", text: "LEFT" },
        { id: "r3", text: "CROSS" },
      ],
    },
    answer: { pairs: { l1: "r1", l2: "r2" } },
  },
  {
    kind: "OUTPUT",
    text: "What does it print?\n\n```python\nprint(6 * 7)\n```",
    body: {},
    answer: { accepted: ["42", "42.0"] },
  },
  {
    kind: "TEXT",
    text: "Why?",
    body: { maxWords: 60 },
    answer: { sample: "Because" },
  },
];

describe("a question in its form", () => {
  it.each(FULL)("keeps a $kind question as it was", (content) => {
    expect(readDraft(draftOf(content), content)).toEqual({
      content,
      problems: [],
    });
  });

  it("leaves empty lines out, and says what is missing", () => {
    const draft = emptyDraft("SINGLE_CHOICE");
    draft.text = "Is it so?";
    draft.options[0]!.text = "yes";
    draft.options[2]!.text = "no";
    expect(readDraft(draft).problems).toEqual(["No right answer is given"]);
    draft.options[0]!.isRight = true;
    const { content, problems } = readDraft(draft);
    expect(problems).toEqual([]);
    expect(content.body).toMatchObject({
      options: [{ text: "yes" }, { text: "no" }],
    });
    draft.options[2]!.isRight = true;
    expect(readDraft(draft).problems).toEqual([
      "Only one option can be right here",
    ]);
  });

  it("gives two entries on the left the same partner", () => {
    const draft = emptyDraft("MATCH");
    draft.text = "Match";
    Object.assign(draft.pairs[0]!, { left: "cat", right: "animal" });
    Object.assign(draft.pairs[1]!, { left: "dog", right: "animal " });
    Object.assign(draft.pairs[2]!, { left: "", right: "plant" });
    const { content, problems } = readDraft(draft);
    expect(problems).toEqual([]);
    expect(content).toMatchObject({
      body: { right: [{ text: "animal" }, { text: "plant" }] },
    });
    const { pairs } = content.answer as { pairs: Record<string, string> };
    expect(new Set(Object.values(pairs)).size).toBe(1);
  });

  it("asks for a word for every blank in the text", () => {
    const draft = { ...emptyDraft("BLANKS"), text: "___ and ___" };
    expect(readDraft({ ...draft, words: ["one"] }).problems).toEqual([
      "A blank has no right answer",
    ]);
    expect(
      readDraft({ ...draft, words: ["one", "two | deux"] }).content.answer,
    ).toEqual({
      blanks: [{ accepted: ["one"] }, { accepted: ["two", "deux"] }],
    });
  });
});
