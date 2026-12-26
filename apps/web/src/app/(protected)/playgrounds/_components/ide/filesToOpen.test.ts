import { expect, it } from "vitest";

import { filesToOpen } from "./filesToOpen";

it("opens what a student works in, the page first", () => {
  const files = {
    "/index.js": {},
    "/package.json": {},
    "/styles.css": {},
    "/index.html": {},
    "/secret.js": { hidden: true },
    "/given.js": { readOnly: true },
  };
  expect(filesToOpen(files)).toEqual([
    "/index.html",
    "/styles.css",
    "/index.js",
  ]);
  expect(filesToOpen(files, (path) => path === "/index.js")).toEqual([
    "/index.js",
  ]);
  const react = { "/index.js": {}, "/public/index.html": {}, "/App.js": {} };
  expect(filesToOpen(react)).toEqual(["/App.js", "/index.js"]);
});
