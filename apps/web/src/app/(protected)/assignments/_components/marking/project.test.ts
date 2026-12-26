import { expect, it } from "vitest";

import { projectFrom } from "./project";

it("runs the work without its tests and hidden files", () => {
  expect(
    projectFrom({
      template: "react",
      files: {
        "/App.js": { code: "app" },
        "/style.css": "body {}",
        "/App.test.js": "test",
        "/answer.js": { code: "secret", hidden: true },
      },
      options: { externalResources: ["https://cdn.example/a.css"] },
    }),
  ).toEqual({
    template: "react",
    customSetup: {},
    files: { "/App.js": "app", "/style.css": "body {}" },
    externalResources: ["https://cdn.example/a.css"],
  });
});

it("is a web page when nobody chose a kind", () => {
  expect(projectFrom({ files: {} }).template).toBe("static");
});
