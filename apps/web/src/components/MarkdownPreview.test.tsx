import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  STATIC_PREVIEW_SANDBOX,
  withStorageShim,
} from "@/app/(protected)/playgrounds/_components/ide/staticPreview";

import { safeMarkdownUrl } from "./markdown-safety";
import MarkdownPreview from "./MarkdownPreview";

const render = (content: string) =>
  renderToStaticMarkup(<MarkdownPreview content={content} />);

describe("MarkdownPreview", () => {
  it("renders ordinary markdown and sized images", () => {
    const html = render(
      "# Title\n\n**bold** [site](https://example.com)\n\n- [x] done\n\n| a |\n| - |\n| b |\n\n```js\nlet a = 1\n```\n\n![alt](https://example.com/a.png {10x20})",
    );
    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain("<table>");
    expect(html).toContain("<pre");
    expect(html).toMatch(
      /<img src="https:\/\/example\.com\/a\.png"[^>]*width="10"/,
    );
  });

  it.each(["iframe", "object", "embed", "form", "base", "meta", "script"])(
    "leaves out %s elements",
    (tag) => {
      const html = render(`before\n\n<${tag} data-x="1"></${tag}>\n\nafter`);
      expect(html).toContain("before");
      expect(html).toContain("after");
      expect(html).not.toContain("data-x");
    },
  );
});

describe("safeMarkdownUrl", () => {
  it.each([
    "https://example.com/a?b=c:d",
    "/courses/1",
    "#section",
    "image.png",
    "mailto:a@example.com",
    "data:image/png;base64,AAAA",
  ])("keeps %s", (url) => {
    expect(safeMarkdownUrl(url)).toBe(url);
  });

  it.each([
    "javascript:x",
    " JavaScript:x",
    "java\nscript:x",
    "data:text/html,x",
  ])("drops %j", (url) => {
    expect(safeMarkdownUrl(url)).toBe("");
  });
});

describe("static preview", () => {
  it("gives submitted pages their own origin", () => {
    expect(STATIC_PREVIEW_SANDBOX.split(" ")).not.toContain(
      "allow-same-origin",
    );
  });

  it("adds storage before the page's own scripts", () => {
    const page = "<!DOCTYPE html><html><head lang='en'><script>1</script>";
    const html = withStorageShim(page);
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html.indexOf("createStorage")).toBeLessThan(
      html.indexOf("<script>1</script>"),
    );
    expect(withStorageShim("<!doctype html><p>x</p>")).toMatch(
      /^<!doctype html><script>/,
    );
  });
});
