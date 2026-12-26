import { expect, it } from "vitest";

import { htmlOfOldText } from "./old-text";

const flat = (text: string) => htmlOfOldText(text).replaceAll("\n", "");

it("keeps headings, lists, code and links", () => {
  expect(flat("# Task\n\nBuild a **page**.\n\n1. One\n2. Two")).toBe(
    "<h1>Task</h1><p>Build a <strong>page</strong>.</p><ol><li>One</li><li>Two</li></ol>",
  );
  expect(flat("```js\nlet a = 1 < 2;\n```")).toBe(
    '<pre><code class="language-js">let a = 1 &lt; 2;</code></pre>',
  );
  expect(flat("[here](https://example.com)")).toBe(
    '<p><a href="https://example.com">here</a></p>',
  );
});

it("adds no empty line to code", () => {
  expect(htmlOfOldText("```\none\ntwo\n```")).toBe(
    "<pre><code>one\ntwo</code></pre>",
  );
});

it("keeps the lines of a plain text", () => {
  expect(flat("First line\nSecond line")).toBe(
    "<p>First line<br>Second line</p>",
  );
});

it("keeps tags that are only talked about", () => {
  expect(flat("Use <section>, not <div>")).toBe(
    "<p>Use &lt;section&gt;, not &lt;div&gt;</p>",
  );
  expect(flat("<h1>Title</h1>")).toBe("&lt;h1&gt;Title&lt;/h1&gt;");
  expect(flat("One<br>Two")).toBe("<p>One<br>Two</p>");
});

it("turns rows of a table into lines, and keeps ticks", () => {
  expect(flat("| Tag | Use |\n| --- | --- |\n| p | text |")).toBe(
    "<p>Tag | Use</p><p>p | text</p>",
  );
  expect(flat("- [x] done\n- [ ] **open**")).toBe(
    '<ul data-type="taskList"><li data-type="taskItem" data-checked="true">done</li><li data-type="taskItem" data-checked="false"><strong>open</strong></li></ul>',
  );
  expect(flat("- [x] done\n- a word")).toContain("[x] done");
});

it("keeps the size of a picture", () => {
  expect(flat("![A cat](https://example.com/cat.png {300x200})")).toContain(
    '<img src="https://example.com/cat.png" alt="A cat" width="300" height="200">',
  );
});
