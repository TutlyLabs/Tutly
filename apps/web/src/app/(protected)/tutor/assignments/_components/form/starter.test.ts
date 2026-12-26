import { expect, it } from "vitest";

import { kindOf, namesIn, readPicked, templateOf, withFiles } from "./starter";

const file = (path: string, code = "", isHidden = false) => ({
  path,
  code,
  isHidden,
});
const picked = (name: string, code: string, folder?: string) => ({
  name,
  size: code.length,
  webkitRelativePath: folder && `${folder}/${name}`,
  text: () => Promise.resolve(code),
});

it("finds the kind of project in its files", () => {
  const kind = (...paths: string[]) => kindOf(paths.map((path) => file(path)));
  expect(kind()).toBe("static");
  expect(kind("/index.html", "/index.js", "/app.test.ts")).toBe("static");
  expect(kind("/index.js")).toBe("vanilla");
  expect(kind("/App.jsx", "/App.test.tsx")).toBe("react");
  expect(kind("/App.tsx")).toBe("react-ts");
  expect(kindOf([file("/App.js", 'import React from "react";')])).toBe("react");
});

it("reads the tasks from the tests that students see", () => {
  const test = `describe("The event loop", () => { it("Task 1: waits", () => {}) })`;
  const files = [
    file("/app.test.ts", test),
    file("/more.test.ts", `it("secret", () => {})`, true),
  ];
  expect(namesIn(files)).toEqual({
    topics: ["The event loop"],
    tests: ["Task 1: waits"],
  });
  expect(templateOf("vanilla", files).files["/more.test.ts"]).toMatchObject({
    hidden: true,
  });
});

it("takes the place of a file with the same path, tests last", () => {
  const files = withFiles(
    [file("/app.test.ts"), file("/index.js", "old")],
    [file("/index.js", "new"), file("/style.css")],
  );
  expect(files.map(({ path, code }) => [path, code])).toEqual([
    ["/index.js", "new"],
    ["/style.css", ""],
    ["/app.test.ts", ""],
  ]);
});

it("reads files and folders, and leaves out what is no text", async () => {
  const { files, refused } = await readPicked([
    picked("index.js", "code"),
    picked("util.js", "code", "starter/src"),
    picked("x.js", "code", "starter/node_modules"),
    picked("photo.png", "\u0000binary"),
  ]);
  expect(files.map(({ path }) => path)).toEqual(["/index.js", "/src/util.js"]);
  expect(refused).toEqual(["photo.png"]);
});
