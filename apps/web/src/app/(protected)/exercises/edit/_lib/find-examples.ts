import type { TextNode } from "@/components/exercise/RichText";

export interface FoundExample {
  input: string;
  expected: string;
  note: string | null;
  /** The first and the last line it stands on. */
  from: number;
  to: number;
}

const NUMBER = String.raw`(?:test\s*(?:case)?\s*)?(?:#|no\.?)?\s*\d*`;
const HEAD = new RegExp(
  String.raw`^\s*(?:sample|example)s?\s*${NUMBER}\s*[:.-]?\s*$`,
  "i",
);
const label = (word: string) =>
  new RegExp(
    String.raw`^\s*(sample|example|expected)?\s*(?:test\s*(?:case)?\s*)?${word}\s*(?:#?\s*\d+)?\s*(?:[:-]\s*(.*)|)$`,
    "i",
  );
const INPUT = label("inputs?");
const OUTPUT = label("outputs?");
const NOTE = /^\s*(?:explanation|because|reason)\s*[:-]?\s*(.*)$/i;
const OTHER =
  /^\s*(?:constraints?|notes?|limits?|hints?|input format|output format|function description|follow[ -]?up|time limit|memory limit)\b/i;

/** "nums = [2,7], target = 9" becomes one line for each value. */
const splitNamed = (line: string) =>
  /^\s*[a-z_]\w*\s*=/i.test(line)
    ? line.split(/,\s*(?=[a-z_]\w*\s*=)/i).map((part) => part.trim())
    : [line];

const trimmed = (lines: string[]) => {
  const [start, end] = [
    lines.findIndex((line) => line.trim()),
    lines.findLastIndex((line) => line.trim()),
  ];
  return start < 0 ? [] : lines.slice(start, end + 1);
};

/**
 * The examples in a pasted text. "Input" alone is mostly the description of the
 * input, so it only counts below "Example" or as "Sample input".
 */
export function findExamples(lines: string[]): FoundExample[] {
  const found: FoundExample[] = [];
  let at = 0;
  while (at < lines.length) {
    const isHead = HEAD.test(lines[at]!);
    const own = INPUT.exec(lines[at]!);
    if (!isHead && !(own?.[1] && !OUTPUT.test(lines[at]!))) {
      at++;
      continue;
    }
    const example = readExample(lines, at, isHead);
    if (example) found.push(example);
    at = example ? example.to + 1 : at + 1;
  }
  return found;
}

function readExample(
  lines: string[],
  from: number,
  isHead: boolean,
): FoundExample | null {
  const input: string[] = [];
  const output: string[] = [];
  const note: string[] = [];
  let part = input;
  let at = isHead ? from + 1 : from;
  let to = from;
  for (; at < lines.length; at++) {
    const line = lines[at]!;
    const given = INPUT.exec(line);
    const wanted = OUTPUT.exec(line);
    const why = NOTE.exec(line);
    if (HEAD.test(line) || OTHER.test(line)) break;
    if (given) {
      if (part !== input || trimmed(input).length > 0) break;
      if (given[2]?.trim()) input.push(...splitNamed(given[2]));
    } else if (wanted) {
      if (part !== input) break;
      part = output;
      if (wanted[2]?.trim()) output.push(wanted[2]);
    } else if (why && part !== input) {
      part = note;
      if (why[1]?.trim()) note.push(why[1]);
    } else if (!line.trim()) {
      // An empty line ends an output or an explanation, not an input.
      if (part !== input && trimmed(part).length > 0) {
        const next = lines.slice(at + 1).find((other) => other.trim());
        if (part === note || !next || !NOTE.test(next)) break;
      }
      part.push(line);
    } else {
      part.push(...(part === input ? splitNamed(line) : [line]));
    }
    if (line.trim()) to = at;
  }
  const expected = trimmed(output).map((line) => line.trimEnd());
  if (expected.length === 0) return null;
  return {
    input: trimmed(input)
      .map((line) => line.trimEnd())
      .join("\n"),
    expected: expected.join("\n"),
    note: trimmed(note).join(" ").trim() || null,
    from,
    to,
  };
}

const BLOCKS = new Set(["paragraph", "heading", "codeBlock"]);

const linesOf = (node: TextNode): string[] => {
  const text = (part: TextNode): string =>
    part.type === "hardBreak"
      ? "\n"
      : (part.text ?? (part.content ?? []).map(text).join(""));
  if (!node.type || BLOCKS.has(node.type)) return text(node).split("\n");
  return (node.content ?? []).flatMap(linesOf);
};

/** The lines of a written text, and the block each one belongs to. */
export function toLines(doc: TextNode) {
  const blocks = doc.content ?? [];
  return blocks.flatMap((block, index) =>
    linesOf(block).map((text) => ({ text, block: index })),
  );
}

export const plainText = (doc: TextNode | null) =>
  doc
    ? toLines(doc)
        .map(({ text }) => text)
        .join("\n")
        .trim()
    : "";

/**
 * The examples of a text, and the text without them: students see them below
 * as tests, and twice would be once too often. A block that also holds other
 * lines stays.
 */
export function takeExamples(doc: TextNode): {
  examples: FoundExample[];
  rest: TextNode;
} {
  const lines = toLines(doc);
  const examples = findExamples(lines.map(({ text }) => text));
  const isInside = (line: number) =>
    examples.some(({ from, to }) => from <= line && line <= to);
  const keep = new Set(
    lines.flatMap(({ text, block }, line) =>
      isInside(line) || !text.trim() ? [] : [block],
    ),
  );
  const touched = new Set(
    lines.flatMap(({ block }, line) => (isInside(line) ? [block] : [])),
  );
  return {
    examples,
    rest: {
      ...doc,
      content: (doc.content ?? []).filter(
        (_, index) => keep.has(index) || !touched.has(index),
      ),
    },
  };
}
