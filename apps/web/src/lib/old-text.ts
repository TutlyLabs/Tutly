import { Marked } from "marked";

const escape = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/**
 * The editor drops what it does not know. So a tag that is only talked about
 * stays as text, and a table becomes one line for each row.
 */
const reader = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    html: ({ text }) =>
      /^<(br|img)\b[^>]*>\s*$/i.test(text) ? text : escape(text),
    checkbox: ({ checked }) => (checked ? "[x] " : "[ ] "),
    code: ({ text, lang }) =>
      `<pre><code${lang ? ` class="language-${escape(lang)}"` : ""}>${escape(text)}</code></pre>`,
    list({ items }) {
      if (!items.every(({ task }) => task)) return false;
      const rows = items.map(({ checked, tokens }) => {
        const text = this.parser.parse(tokens).replace(/\[[x ]\] /, "");
        return `<li data-type="taskItem" data-checked="${Boolean(checked)}">${text}</li>`;
      });
      return `<ul data-type="taskList">${rows.join("")}</ul>`;
    },
    table({ header, rows }) {
      return [header, ...rows]
        .map((row) =>
          row.map(({ tokens }) => this.parser.parseInline(tokens)).join(" | "),
        )
        .map((line) => `<p>${line}</p>`)
        .join("");
    },
  },
});

/** Pictures used to have their size behind the address: `(url {300x200})`. */
const SIZED_PICTURE = /!\[(.*?)\]\((\S+?)\s+\{(\d+)x(\d+)\}\)/g;

/** Text from before the editor, with its headings and lists, as HTML for it. */
export const htmlOfOldText = (text: string) =>
  reader.parse(
    text.replace(
      SIZED_PICTURE,
      (_, alt: string, url: string, width: string, height: string) =>
        `<img src="${escape(url)}" alt="${escape(alt)}" width="${width}" height="${height}">`,
    ),
    { async: false },
  );
