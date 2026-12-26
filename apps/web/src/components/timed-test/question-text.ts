import { splitAtBlanks } from "@tutly/utils/papers";

export type Inline =
  | { type: "text" | "bold" | "italic" | "code"; text: string }
  | { type: "formula"; text: string; isBlock: boolean }
  | { type: "image"; src: string; alt: string }
  /** From 0, in the order of the text. */
  | { type: "blank"; index: number };

export type Block =
  | { type: "lines"; lines: Inline[][] }
  | { type: "list"; items: Inline[][] }
  | { type: "code"; text: string };

/** Never typed by anybody, so it can stand for a blank until the end. */
const MARK = "\uE000";

const INLINE =
  /(?<blank>\uE000)|`(?<code>[^`\n]+)`|\*\*(?<bold>[^*\n]+)\*\*|\*(?<italic>[^*\s][^*\n]*)\*|!\[(?<alt>[^\]\n]*)\]\((?<src>[^)\s]+)\)|\$\$(?<block>[^$]{1,2000})\$\$|(?<!\$|\\|\w)\$(?!\s)(?<formula>[^$\n]{1,500}?)(?<!\s|\\)\$(?![\d$])/g;

function readInline(text: string, count: () => number): Inline[] {
  const parts: Inline[] = [];
  let from = 0;
  const addText = (to: number) => {
    if (to > from) parts.push({ type: "text", text: text.slice(from, to) });
  };
  for (const found of text.matchAll(INLINE)) {
    const { blank, code, bold, italic, alt, src, block, formula } =
      found.groups!;
    addText(found.index);
    from = found.index + found[0].length;
    if (blank) parts.push({ type: "blank", index: count() });
    else if (code) parts.push({ type: "code", text: code });
    else if (bold) parts.push({ type: "bold", text: bold });
    else if (italic) parts.push({ type: "italic", text: italic });
    else if (src) parts.push({ type: "image", src, alt: alt ?? "" });
    else
      parts.push({
        type: "formula",
        text: (block ?? formula)!,
        isBlock: block !== undefined,
      });
  }
  addText(text.length);
  return parts;
}

const ITEM = /^\s*[-•]\s+/;

/** The small part of Markdown that questions use, without any HTML. */
export function readBlocks(text: string, hasBlanks = false): Block[] {
  const source = hasBlanks ? splitAtBlanks(text).join(MARK) : text;
  let blanks = 0;
  const count = () => blanks++;
  const blocks: Block[] = [];
  let lines: string[] = [];

  const endLines = () => {
    const filled = lines.filter((line) => line.trim());
    if (filled.length > 0) {
      const isList = filled.every((line) => ITEM.test(line));
      const read = filled.map((line) =>
        readInline(line.replace(isList ? ITEM : "", "").trim(), count),
      );
      blocks.push(
        isList ? { type: "list", items: read } : { type: "lines", lines: read },
      );
    }
    lines = [];
  };

  const all = source.split("\n");
  for (let index = 0; index < all.length; index++) {
    const line = all[index]!;
    if (/^\s*```/.test(line)) {
      endLines();
      const end = all.findIndex(
        (other, at) => at > index && /^\s*```\s*$/.test(other),
      );
      const last = end < 0 ? all.length : end;
      blocks.push({
        type: "code",
        text: all.slice(index + 1, last).join("\n"),
      });
      index = last;
    } else if (!line.trim()) endLines();
    else {
      // A list may follow a sentence without an empty line.
      if (lines.length > 0 && ITEM.test(line) !== ITEM.test(lines[0]!))
        endLines();
      lines.push(line);
    }
  }
  endLines();
  return blocks;
}

/** One line without signs, for lists of questions. */
export const plainText = (text: string) =>
  readBlocks(text)
    .flatMap((block) =>
      block.type === "code"
        ? []
        : (block.type === "list" ? block.items : block.lines).map((line) =>
            line.map((part) => ("text" in part ? part.text : "")).join(""),
          ),
    )
    .join(" ")
    .replace(/_{3,}/g, "__")
    .trim();
