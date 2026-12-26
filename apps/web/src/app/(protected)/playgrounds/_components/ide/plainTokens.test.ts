import { expect, it } from "vitest";

import { RULES } from "./plainTokens";

/** The first rule that fits at the start, as the editor looks for one. */
function first(code: string) {
  for (const [pattern, action] of RULES) {
    const found = new RegExp(`^(?:${pattern.source})`).exec(code);
    if (found) return [found[0], JSON.stringify(action)] as const;
  }
  return null;
}

it.each([
  ["<h1>Hello</h1>", "<h1", "tag"],
  ["</Card>", "</Card", "tag"],
  ["onClick={add}", "onClick", "attribute.name"],
  ["useState(0)", "useState", "attribute.name"],
  [".log(1)", ".log", "attribute.name"],
  ["title: 1", "title", "attribute.name"],
  ["true;", "true", "number"],
  ["i<rows.length", "i<", "identifier"],
])("knows %s", (code, text, token) => {
  const [found, action] = first(code)!;
  expect(found).toBe(text);
  expect(action).toContain(`"${token}"`);
});

it("leaves the rest to the editor", () => {
  for (const code of ["< b", "count + 1", "truely", "=> x", "const a"])
    expect(first(code)).toBeNull();
  expect(first("if (a)")![1]).toContain("@keywords");
});
