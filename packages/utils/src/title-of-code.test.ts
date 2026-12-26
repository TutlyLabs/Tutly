import { describe, expect, it } from "vitest";

import { HTML_STARTER } from "./playground-starter";
import { titleOfCode } from "./title-of-code";

describe("the name of a playground", () => {
  it.each([
    ["<title>My shop &amp; more</title><h1>Welcome</h1>", "My shop & more"],
    ["<title>Document</title><h1>Hello <b>Anjali</b></h1>", "Hello Anjali"],
    [
      "<title>Document</title><h1 class='big'>\n  Todo\n  list </h1>",
      "Todo list",
    ],
    ["<header>No heading</header>", null],
    ["<h1>Never closed", null],
  ])("is taken from %s", (html, name) => {
    expect(titleOfCode({ "/index.html": html })).toBe(name);
  });

  it("comes from a component, but not from its variables", () => {
    const page = { "/public/index.html": "<title>React App</title>" };
    const of = (code: string) => titleOfCode({ ...page, "/App.js": code });
    expect(of("return <h1>Weather</h1>")).toBe("Weather");
    expect(of("return <h1>{city}</h1>")).toBeNull();
    expect(titleOfCode({ "/notes.md": "<h1>Weather</h1>" })).toBeNull();
  });

  it("is left open for what a template begins with", () => {
    expect(titleOfCode(HTML_STARTER)).toBeNull();
    expect(titleOfCode({ "/App.vue": "<h1>Hello world!</h1>" })).toBeNull();
  });

  it("is quick for a large file and never long", () => {
    const start = performance.now();
    titleOfCode({ "/index.html": "<h1><title>".repeat(25_000) });
    expect(performance.now() - start).toBeLessThan(200);
    const long = `<h1>${"a".repeat(200)}</h1>`;
    expect(titleOfCode({ "/index.html": long })).toHaveLength(80);
  });
});
