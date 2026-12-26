import { expect, it } from "vitest";

import { withWords } from "./draft";

const agreed = { words: "Clean code", mayShow: true };
const draft = { score: 8, ...agreed };

it("asks again when words that may be shown are changed", () => {
  const changed = withWords(agreed, draft, "Clean code, late");
  expect(changed).toEqual({
    score: 8,
    words: "Clean code, late",
    mayShow: false,
  });
  const again = { ...changed, mayShow: true };
  expect(withWords(agreed, again, "Clean code, but late").mayShow).toBe(true);
});

it("keeps a first yes while the sentence is still being written", () => {
  const first = { words: "", mayShow: false };
  const yes = { score: 8, words: "Clean", mayShow: true };
  expect(withWords(first, yes, "Clean code").mayShow).toBe(true);
});
