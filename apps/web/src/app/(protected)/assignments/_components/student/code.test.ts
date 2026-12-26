import { describe, expect, it } from "vitest";

import { filesOf, tokensOf } from "./code";

describe("filesOf", () => {
  it("shows what the student wrote, the main file first", () => {
    const files = filesOf({
      "/package.json": { code: "{}" },
      "/src/styles.css": { code: "a {}" },
      "/src/Cart.jsx": { code: "export {}" },
      "/src/App.jsx": { code: "export default App" },
      "/src/App.test.jsx": { code: "it()" },
      "/public/index.html": { code: "<div>" },
      "/vite.config.js": "export default {}",
      "/empty.js": { code: "  " },
      "/secret.js": { code: "x", hidden: true },
    });
    expect(files.map(({ name }) => name)).toEqual([
      "App.jsx",
      "Cart.jsx",
      "styles.css",
    ]);
  });

  it("reads plain text files, and nothing from anything else", () => {
    expect(filesOf({ "/index.html": "<p>Hi</p>" })).toEqual([
      { path: "/index.html", name: "index.html", code: "<p>Hi</p>" },
    ]);
    expect(filesOf(null)).toEqual([]);
    expect(filesOf("text")).toEqual([]);
  });
});

describe("tokensOf", () => {
  const show = (name: string, code: string) =>
    tokensOf({ path: name, name, code });

  it("keeps every character", () => {
    const code = "const a = `x ${1}`; // note\nif (a) go('b');\n/* open";
    expect(
      show("a.js", code)
        .map(([, text]) => text)
        .join(""),
    ).toBe(code);
  });

  it("tells words, texts, calls and notes apart", () => {
    const kinds = (name: string, code: string) =>
      show(name, code).filter(([kind]) => kind);
    expect(kinds("a.js", 'return go("if") // return')).toEqual([
      ["word", "return"],
      ["call", "go"],
      ["text", '"if"'],
      ["note", "// return"],
    ]);
    expect(kinds("a.html", '<p class="x">if</p>')).toEqual([
      ["call", "p"],
      ["text", '"x"'],
      ["call", "p"],
    ]);
    expect(kinds("a.css", "a { color: #fff; }")).toEqual([
      ["call", "color"],
      ["text", "#fff"],
    ]);
  });
});
