import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  STATIC_PREVIEW_SANDBOX,
  withStandins,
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

describe("an answer of the assistant", () => {
  const answer = (content: string) =>
    renderToStaticMarkup(<MarkdownPreview content={content} isAnswer />);

  it("keeps words, tables and links to pages of Tutly", () => {
    const html = answer(
      "**3 mentors** in [Web](/courses/detail?id=c1)\n\n| Name |\n| - |\n| Arjun, < 5 |",
    );
    expect(html).toContain("<strong>3 mentors</strong>");
    expect(html).toContain('href="/courses/detail?id=c1"');
    expect(html).toContain("<table>");
    expect(html).toContain("&lt; 5");
  });

  it.each([
    "![x](https://evil.test/?marks=8)",
    "![x][1]\n\n[1]: https://evil.test/?marks=8",
    "[x](https://evil.test/?marks=8)",
    "[x](//evil.test/?marks=8)",
    "<https://evil.test/?marks=8>",
    '<img src="https://evil.test/?marks=8">',
    '<p style="background:url(https://evil.test/?marks=8)">x</p>',
    "![x](https://evil.test/?marks=8 {10x20})",
  ])("loads nothing and leads nowhere else: %s", (content) => {
    expect(answer(content)).not.toMatch(
      /(?:src|href|style|srcset|poster)="[^"]*evil/,
    );
    expect(answer(content)).not.toContain("<img");
  });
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

  it("adds the stand-ins before the page's own scripts", () => {
    const page = "<!DOCTYPE html><html><head lang='en'><script>1</script>";
    const html = withStandins(page);
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html.indexOf("standins.js")).toBeLessThan(
      html.indexOf("<script>1</script>"),
    );
    expect(withStandins("<!doctype html><p>x</p>")).toMatch(
      /^<!doctype html><script src=/,
    );
  });
});
