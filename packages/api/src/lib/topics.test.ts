import { describe, expect, it } from "vitest";

import { readTestTitle, realName, topicOfClass, topicsOf } from "./topics";

describe("the name in a test title", () => {
  it("is read from the group and the test", () => {
    expect(
      readTestTitle(
        "/app.test.ts > Assignment: Fetch Users using Async and Await > Task 1: Fetch users data",
      ),
    ).toEqual({
      topic: "Fetch Users using Async and Await",
      test: "Fetch users data",
    });
    expect(readTestTitle("Assignment 3.4: Arrays > adds an item")).toEqual({
      topic: "Arrays",
      test: "adds an item",
    });
    expect(readTestTitle("/src/cart.spec.tsx > empties the cart")).toEqual({
      topic: null,
      test: "empties the cart",
    });
  });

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

describe("the topics of an assignment", () => {
  const group = (title: string) =>
    `import x from "./x";\ndescribe("${title}", () => {\n  describe("inner", () => {});\n});`;

  it("come from the test files that students can open", () => {
    expect(
      topicsOf({
        files: {
          "/App.tsx": group("Not a test"),
          "/app.test.ts": group("Assignment: Fetch users"),
          "/list.test.tsx": {
            code: `// describe("Old", f);\n/*\n * describe("Older", f);\n */\n${group("Lists")}`,
          },
          "/again.test.ts": group("Assignment 2: Lists"),
        },
      }),
    ).toEqual(["Fetch users", "Lists"]);
  });

  it("never include a hidden test, however it was hidden", () => {
    const topics = topicsOf({
      files: {
        "/app.test.ts": group("Visible topic"),
        "/__hidden__/a.test.ts": group("Secret by folder"),
        "/src/__hidden__/b.test.ts": group("Secret by inner folder"),
        "/c.test.ts": { code: group("Secret by mark"), hidden: true },
        "/d.test.ts": group("Secret by sidecar"),
        "/solution/e.test.ts": group("Secret by solution"),
        "/f.solution.test.ts": group("Secret by name"),
      },
      fileMeta: { "/d.test.ts": { hidden: true } },
    });
    expect(topics).toEqual(["Visible topic"]);
  });

  it("are empty without a real name", () => {
    expect(topicsOf({})).toEqual([]);
    expect(topicsOf({ files: { "/a.test.ts": "test('adds', f)" } })).toEqual(
      [],
    );
    expect(topicsOf({ files: { "/a.test.ts": group("App tests") } })).toEqual(
      [],
    );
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
