import { describe, expect, it } from "vitest";

import type { SandpackTemplate } from "./template-policy";
import { projectsForRunner } from "./template-policy";

const template: SandpackTemplate = {
  template: "react",
  files: {
    "/App.js": "starter",
    "/App.test.js": "visible test",
    "/setupTests.js": "setup of the teacher",
    "/package.json": "{}",
    "/__hidden__/a.test.js": "hidden test",
    "/__hidden__/helper.js": "hidden helper",
    "/marked.test.js": { code: "marked test", hidden: true },
    "/solution/App.js": "solution",
  },
};

const work = {
  "/App.js": "answer",
  "/more.js": "more work",
  "/package.json": '{ "dependencies": {} }',
  "/App.test.js": "changed test",
  "/own.test.js": "own test",
  "/__hidden__/a.test.js": "changed hidden test",
  "/setupTests.js": "changed setup",
  "/.babelrc": "own settings",
  "/node_modules/expect/index.js": "own package",
};

describe("what the runner opens", () => {
  const { visible, hidden } = projectsForRunner(template, work);

  it("is first the work with the tests that students can read", () => {
    expect(visible).toEqual({
      template: "react",
      files: {
        "/App.js": "answer",
        "/more.js": "more work",
        "/package.json": '{ "dependencies": {} }',
        "/App.test.js": "visible test",
        "/setupTests.js": "setup of the teacher",
      },
    });
    expect(JSON.stringify(visible)).not.toMatch(/hidden|marked|solution/);
  });

  it("is then the same work with the hidden tests only", () => {
    expect(hidden?.files).toEqual({
      "/App.js": "answer",
      "/more.js": "more work",
      "/package.json": '{ "dependencies": {} }',
      "/setupTests.js": "setup of the teacher",
      "/__hidden__/a.test.js": "hidden test",
      "/__hidden__/helper.js": "hidden helper",
      "/marked.test.js": { code: "marked test", hidden: true },
      "/solution/App.js": "solution",
    });
  });

  it("is only one project without hidden tests", () => {
    const files = { "/App.js": "starter", "/__hidden__/notes.md": "notes" };
    expect(projectsForRunner({ files }, null)).toEqual({
      visible: { files: { "/App.js": "starter" } },
      hidden: null,
    });
  });
});
