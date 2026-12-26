import { describe, expect, it } from "vitest";

import { buildStaticPage } from "./static-page";

const page = (html: string, rest: Record<string, string> = {}) =>
  buildStaticPage({ "/index.html": html, ...rest });

describe("buildStaticPage", () => {
  it("puts styles and scripts of the project into the page", () => {
    const html = page(
      '<!DOCTYPE html><html><head><link rel="stylesheet" href="/a.css"></head><body><h1>Hi</h1><script src="/a.js"></script></body></html>',
      { "/a.css": "h1{}", "/a.js": "run('$&')", "/package.json": "{}" },
    );
    expect(html).toContain('<style data-src="/a.css">\nh1{}');
    expect(html).toContain("run('$&')");
    expect(html).not.toMatch(/href="\/a\.css"|src="\/a\.js"><|package/);
    expect(html.indexOf("standins.js")).toBeLessThan(html.indexOf("h1{}"));
    expect(html.indexOf("<h1>Hi")).toBeLessThan(html.indexOf("run("));
  });

  it("does the same for a page without closing tags", () => {
    const html = page("<!doctype html><h1>Hi", {
      "/a.css": "h1{}",
      "/a.js": "run()",
    });
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html.indexOf("h1{}")).toBeLessThan(html.indexOf("<h1>Hi"));
    expect(html.indexOf("<h1>Hi")).toBeLessThan(html.indexOf("run()"));
  });

  it("keeps links to other sites and does not need a page", () => {
    const font = '<link href="https://fonts.example/a.css" rel="stylesheet">';
    expect(page(`<head>${font}</head>`)).toContain(font);
    expect(buildStaticPage({ "/a.js": "run()" })).toContain("run()");
  });

  it("does not run the tests of the assignment", () => {
    const html = buildStaticPage({ "/a.js": "run()", "/a.test.js": "it()" });
    expect(html).toContain("run()");
    expect(html).not.toContain("it()");
  });
});
