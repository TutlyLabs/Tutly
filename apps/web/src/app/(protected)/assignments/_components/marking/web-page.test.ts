import { describe, expect, it } from "vitest";

import { STORAGE, webPageOf } from "./web-page";

describe("webPageOf", () => {
  it("puts styles and scripts into the page", () => {
    const page = webPageOf({
      "/index.html": {
        code: '<link rel="stylesheet" href="./style.css"><p>Hi</p><script src="script.js"></script>',
      },
      "/style.css": { code: "p { color: red }" },
      "/script.js": { code: "go('$&')" },
    });
    expect(page).toBe(
      STORAGE +
        "<style>p { color: red }</style><p>Hi</p><script>go('$&')</script>",
    );
  });

  it("keeps what it does not have, such as a library or an icon", () => {
    const code =
      '<link rel="icon" href="a.ico"><script src="https://cdn.test/x.js"></script>';
    expect(webPageOf({ "/index.html": code })).toBe(STORAGE + code);
  });

  it("lets a deferred script wait for the page", () => {
    expect(
      webPageOf({
        "/index.html": '<script defer src="/a.js"></script><p>Hi</p>',
        "/a.js": "run()",
      }),
    ).toBe(STORAGE + '<script type="module">run()</script><p>Hi</p>');
  });

  it("gives the page a storage before its own scripts, below the doctype", () => {
    const code =
      "<!doctype html>\n<html><head><script>a()</script></head></html>";
    expect(webPageOf({ "/index.html": code })).toBe(
      `<!doctype html>\n<html><head>${STORAGE}<script>a()</script></head></html>`,
    );
  });

  it("has nothing to show without a page", () => {
    expect(webPageOf({ "/a.js": "run()" })).toBeNull();
    expect(webPageOf(undefined)).toBeNull();
  });
});
