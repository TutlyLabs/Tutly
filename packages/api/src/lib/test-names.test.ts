import { describe, expect, it } from "vitest";

import {
  readTestNames,
  realName,
  testNamesOf,
  topicOfClass,
} from "./test-names";

describe("the name in a title", () => {
  it.each([
    ["Assignment 8 - Closures", "Closures"],
    ["Assignment 8 – Closures", "Closures"],
    ["Task 12) Sort the list", "Sort the list"],
    ["Class Components", "Class Components"],
    ["Test your knowledge", "Test your knowledge"],
    ["Test 2D arrays", "Test 2D arrays"],
    ["  Two   Sum ", "Two Sum"],
    ["App component tests", null],
    ["Assignment 8", null],
    ["Assignment", null],
    ["Unit tests", null],
    ["<App />", null],
    ["42", null],
    ["", null],
  ])("%j is %j", (title, expected) => {
    expect(realName(title)).toBe(expected);
  });

  it("stays fast on odd titles", () => {
    const started = performance.now();
    for (const odd of ["1.", "- ", "_", "Task ", "– "])
      realName(odd.repeat(50_000));
    expect(performance.now() - started).toBeLessThan(500);
  });
});

describe("the names in the tests of an assignment", () => {
  const file = (group: string, ...tests: string[]) =>
    [
      `import x from "./x";`,
      `describe("${group}", () => {`,
      `  describe("inner", () => {`,
      ...tests.map((test) => `    it(${JSON.stringify(test)}, () => {});`),
      `  });`,
      `});`,
    ].join("\n");

  it("come from the test files that students can open", () => {
    expect(
      testNamesOf({
        files: {
          "/App.tsx": file("Not a test", "not a test"),
          "/app.test.ts": file("Assignment: Fetch users", "Task 1: Fetch"),
          "/list.test.tsx": {
            code: `// it("old", f);\n/*\n * it("older", f);\n */\n${file("Lists", 'shows "Try again"', "isn't empty")}`,
          },
          "/again.test.ts": file("Assignment 2: Lists", "Task 1: Fetch"),
        },
      }),
    ).toEqual({
      topics: ["Fetch users", "Lists"],
      tests: ["Task 1: Fetch", 'shows "Try again"', "isn't empty"],
    });
  });

  it("are read from every usual way to write a test", () => {
    const code = [
      `test('single', f)`,
      "it(`backtick`, f)",
      "it(`adds ${n}`, f)",
      `it.skip(\n    "skipped", f)`,
      `it.each([1])("each %s", f)`,
      `/a/.test("not a test")`,
      `commit("not a test")`,
      `it("", f)`,
    ].join("\n");
    expect(testNamesOf({ files: { "/a.test.js": code } })).toEqual({
      topics: [],
      tests: ["single", "backtick", "skipped"],
    });
  });

  it("never include a hidden test, however it was hidden", () => {
    const secret = file("Secret topic", "secret test");
    expect(
      testNamesOf({
        files: {
          "/app.test.ts": file("Visible topic", "visible test"),
          "/__hidden__/a.test.ts": secret,
          "/src/__hidden__/b.test.ts": secret,
          "/c.test.ts": { code: secret, hidden: true },
          "/d.test.ts": secret,
          "/solution/e.test.ts": secret,
          "/f.solution.test.ts": secret,
        },
        fileMeta: { "/d.test.ts": { hidden: true } },
      }),
    ).toEqual({ topics: ["Visible topic"], tests: ["visible test"] });
  });

  it("are empty without tests, and when nothing was stored", () => {
    const none = { topics: [], tests: [] };
    expect(testNamesOf({})).toEqual(none);
    expect(readTestNames(null)).toEqual(none);
    expect(readTestNames({ topics: "Lists" })).toEqual(none);
  });

  it("are read quickly from an odd file", () => {
    const started = performance.now();
    testNamesOf({
      files: {
        "/a.test.ts": `it("${"\\".repeat(50_000)}\n${'it("'.repeat(50_000)}`,
      },
    });
    expect(performance.now() - started).toBeLessThan(1_000);
  });
});

describe("the name of a class", () => {
  it.each([
    ["session-52", ["Fetch users"], "Fetch users"],
    ["Class 12", ["Fetch users"], "Fetch users"],
    ["52", ["Fetch users"], "Fetch users"],
    ["session-52", ["Fetch users", "Lists"], null],
    ["session-52", [], null],
    ["Closures", ["Fetch users"], null],
    ["React 19", ["Fetch users"], null],
  ])("%j about %j is %j", (title, topics, expected) => {
    expect(topicOfClass(title, topics)).toBe(expected);
  });
});
