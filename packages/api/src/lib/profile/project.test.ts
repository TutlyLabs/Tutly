import { describe, expect, it } from "vitest";

import { PROJECT_LIMITS, projectOf, projectProblem } from "./project";

const template = {
  template: "react",
  customSetup: {
    dependencies: { react: "19.0.0" },
    entry: "/index.js",
    secret: "no",
  },
  options: {
    externalResources: ["https://cdn.example/a.css"],
    bundlerURL: "https://elsewhere.example",
  },
  files: {
    "/App.js": "starter",
    "/index.js": { code: "entry", readOnly: true },
    "/App.test.js": "visible test",
    "/solution.js": "solution",
    "/solution/App.js": "solution",
    "/__hidden__/App.test.js": "hidden test",
    "/notes.md": { code: "for teachers", hidden: true },
  },
};

describe("projectOf", () => {
  it("keeps the student's code and drops tests, solutions and hidden files", () => {
    const project = projectOf("SANDBOX", template, {
      "/App.js": "mine",
      "/extra.css": { code: "p{}" },
      "/App.test.js": "my copy of the test",
      "/notes.md": "guessed the name",
      "/solution.js": "guessed the name",
    });
    expect(project).toEqual({
      template: "react",
      files: { "/App.js": "mine", "/index.js": "entry", "/extra.css": "p{}" },
      customSetup: { dependencies: { react: "19.0.0" }, entry: "/index.js" },
      externalResources: ["https://cdn.example/a.css"],
    });
  });

  it("works without a saved template", () => {
    const page = projectOf("HTML_CSS_JS", null, { "/index.html": "<h1>Hi" });
    expect(page).toMatchObject({
      template: "static",
      files: { "/index.html": "<h1>Hi" },
    });
    expect(projectOf("REACT", null, {}).template).toBe("react");
  });
});

describe("projectProblem", () => {
  const withFiles = (files: Record<string, string>) =>
    projectProblem(projectOf("HTML_CSS_JS", null, files));

  it("refuses what is empty or too large", () => {
    expect(withFiles({ "/index.html": "x" })).toBeNull();
    expect(withFiles({})).toContain("no files");
    expect(withFiles({ "/a.js": "x".repeat(PROJECT_LIMITS.bytes) })).toContain(
      "512 KB",
    );
    const many = Array.from({ length: 101 }, (_, n) => [`/${n}.js`, ""]);
    expect(withFiles(Object.fromEntries(many))).toContain("100 files");
  });
});
