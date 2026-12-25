import { describe, expect, it } from "vitest";

import type { SandpackTemplate } from "./template-policy";
import {
  projectTestRunForViewer,
  separateHiddenTests,
} from "./test-visibility";

const template: SandpackTemplate = {
  files: {
    "/App.js": "app",
    "/App.test.js": "visible",
    "/final.test.js": { code: "secret", hidden: true },
    "/__hidden__/old.test.js": "secret",
    "/solution/App.test.js": "secret",
  },
};

describe("the results of a run", () => {
  const seenByStudents = (
    results: {
      title: string;
      file?: string;
      visibility?: "HIDDEN" | "VISIBLE";
    }[],
    from = template,
  ) =>
    separateHiddenTests({ results }, from)
      .results.filter(({ visibility }) => visibility === "VISIBLE")
      .map(({ title }) => title);

  it("are hidden with their file, however it was hidden", () => {
    expect(
      seenByStudents([
        { title: "/App.test.js > renders" },
        { title: "/final.test.js > secret" },
        { title: "final.test.js > secret" },
        { title: "/__hidden__/old.test.js > secret" },
        { title: "/src/__HIDDEN__/new.test.js > secret" },
        { title: "/solution/App.test.js > secret" },
        { title: "renders", file: "/App.test.js" },
        { title: "secret", file: "/final.test.js" },
        { title: "secret", visibility: "HIDDEN" },
      ]),
    ).toEqual(["/App.test.js > renders", "renders"]);
  });

  it("without a file are hidden only when they could be a hidden test", () => {
    const unknown = [{ title: "adds" }];
    expect(seenByStudents(unknown)).toEqual([]);
    const onlyFolder = {
      files: { "/App.test.js": "visible", "/__hidden__/a.test.js": "secret" },
    };
    expect(seenByStudents(unknown, onlyFolder)).toEqual(["adds"]);
  });
});

describe("the error of a failed run", () => {
  const told = (errorMessage: string, from = template) =>
    separateHiddenTests({ errorMessage }, from).studentMessage;

  it.each([
    "sandbox boot failed: SyntaxError: /App.js: Unexpected token (3:1)",
    "runner timeout",
  ])("is shown when it is about the student's work: %s", (message) => {
    expect(told(message)).toBe(message);
  });

  it.each([
    "SyntaxError: /final.test.js: Unexpected token",
    "Cannot find module './final.test.js' from /App.js",
    "/__hidden__/helpers.js is missing in /App.test.js",
    "page error: Error: expected the secret to be 42",
  ])("is replaced when it could come from a hidden test: %s", (message) => {
    expect(told(message)).toBe("The tests could not be run.");
  });

  it("is shown as it is without hidden tests", () => {
    const open = { files: { "/App.js": "app", "/App.test.js": "visible" } };
    expect(told("page error: x is not defined", open)).toBe(
      "page error: x is not defined",
    );
  });
});

describe("a run as its viewer sees it", () => {
  type Run = Parameters<typeof projectTestRunForViewer>[0];
  const run = {
    status: "FAILED",
    visiblePassed: 1,
    visibleTotal: 2,
    hiddenPassed: 0,
    hiddenTotal: 1,
    errorMessage: null,
    jestReport: { testsByPath: { "/final.test.js": [] } },
    outputSummary: {
      results: [
        {
          title: "/App.test.js > renders",
          visibility: "VISIBLE",
          passed: true,
        },
        {
          title: "/final.test.js > secret",
          visibility: "VISIBLE",
          passed: false,
        },
      ],
    },
  } as unknown as Run;
  const as = (role: string, isOwnerOfSubmission: boolean, dueDate?: Date) =>
    projectTestRunForViewer(
      run,
      { dueDate: dueDate ?? null },
      { role, isOwnerOfSubmission },
      template,
    );

  it("hides a hidden test in a run from before the check", () => {
    const seen = as("STUDENT", true);
    expect(JSON.stringify(seen)).not.toContain("final.test.js");
    expect(seen).toMatchObject({
      visiblePassed: 1,
      visibleTotal: 1,
      hiddenTotal: 0,
      outputSummary: { results: [{ title: "/App.test.js > renders" }] },
    });
  });

  it("gives the corrected counts before the deadline too", () => {
    const tomorrow = new Date(Date.now() + 86_400_000);
    expect(as("STUDENT", true, tomorrow).outputSummary).toMatchObject({
      results: [],
      aggregateOnly: { visiblePassed: 1, visibleTotal: 1 },
    });
  });

  it("is complete for staff, but not for a mentor's own work", () => {
    expect(as("INSTRUCTOR", false)).toBe(run);
    expect(as("MENTOR", false)).toBe(run);
    expect(JSON.stringify(as("MENTOR", true))).not.toContain("final.test.js");
  });

  it("keeps details that name a hidden file from students", () => {
    const [result] = separateHiddenTests(
      {
        results: [
          {
            title: "/App.test.js > renders",
            passed: false,
            error: "Cannot find /__hidden__/helpers.js",
          },
        ],
      },
      template,
    ).results;
    const seen = projectTestRunForViewer(
      {
        ...run,
        outputSummary: { results: [result], checkedForStudents: true },
      },
      { dueDate: null },
      { role: "STUDENT", isOwnerOfSubmission: true },
    );
    expect(seen.outputSummary).toMatchObject({
      results: [{ title: "/App.test.js > renders", passed: false }],
    });
    expect(JSON.stringify(seen)).not.toContain("helpers.js");
  });
});
