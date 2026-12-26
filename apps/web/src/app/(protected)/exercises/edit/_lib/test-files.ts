import { strFromU8, unzipSync } from "fflate";

export interface NamedText {
  name: string;
  text: string;
}

export interface PairedTests {
  tests: { name: string; input: string; expected: string }[];
  /** Files that belong to nothing, for telling the teacher. */
  left: string[];
}

const MAX_BYTES = 6 * 1024 * 1024;
const word = (words: string, ending: string) =>
  new RegExp(`(?<![a-z])(?:${words})(?![a-z])|(?<=\\.)[${ending}]$`, "gi");
const OUTPUT = word("outputs?|out|answers?|ans|expected|solutions?", "ao");
const INPUT = word("inputs?|in|questions?", "i");

/** What a Mac and others put into a zip beside the files. */
const isJunk = (name: string) =>
  /(?:^|\/)(?:__MACOSX\/|\._|\.DS_Store|Thumbs\.db)/.test(name) ||
  name.endsWith("/");

type Side = "input" | "expected";

/** "input03.txt", "3.in", "case-3/in.txt" and "3.txt" next to "3.ans". */
function sideOf(name: string): { side: Side; key: string } {
  const words = name
    .replace(/([a-z])(\d)/gi, "$1 $2")
    .replace(/(\d)([a-z])/gi, "$1 $2");
  const side = words.search(OUTPUT) >= 0 ? "expected" : "input";
  const key = words
    .replace(side === "expected" ? OUTPUT : INPUT, " ")
    .replace(/\.(?:txt|dat|text)$/i, "")
    .replace(/[^a-z0-9]+/gi, " ")
    .trim()
    .toLowerCase()
    .split(" ")
    // 3, 03 and 003 are the same test.
    .map((word) => (/^\d+$/.test(word) ? String(Number(word)) : word))
    .join(" ");
  return { side, key };
}

const inOrder = new Intl.Collator("en", { numeric: true }).compare;

export function pairTests(files: NamedText[]): PairedTests {
  const pairs = new Map<string, Partial<Record<Side, NamedText>>>();
  const left: string[] = [];
  for (const file of files) {
    const { side, key } = sideOf(file.name);
    const pair = pairs.get(key) ?? {};
    if (pair[side]) left.push(file.name);
    else pairs.set(key, { ...pair, [side]: file });
  }
  const tests: PairedTests["tests"] = [];
  const sorted = [...pairs].sort(([a], [b]) => inOrder(a, b));
  for (const [, { input, expected }] of sorted) {
    if (input && expected)
      tests.push({
        name: input.name,
        input: input.text,
        expected: expected.text,
      });
    else left.push((input ?? expected)!.name);
  }
  return { tests, left };
}

/** Text files, a zip with them, or both. */
export async function readTestFiles(files: File[]): Promise<PairedTests> {
  const all: NamedText[] = [];
  let size = 0;
  const add = (name: string, bytes: Uint8Array) => {
    size += bytes.length;
    if (size > MAX_BYTES)
      throw new Error("These tests are larger than 6 MB together.");
    all.push({ name, text: strFromU8(bytes).replace(/^\uFEFF/, "") });
  };
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (/\.zip$/i.test(file.name)) {
      let left = MAX_BYTES;
      const inside = unzipSync(bytes, {
        // The size is known before anything is unpacked.
        filter: ({ name, originalSize }) => {
          if (isJunk(name)) return false;
          left -= originalSize;
          if (left < 0)
            throw new Error("These tests are larger than 6 MB together.");
          return true;
        },
      });
      for (const [name, content] of Object.entries(inside)) add(name, content);
    } else if (!isJunk(file.name)) {
      add(file.name, bytes);
    }
  }
  return pairTests(all);
}

const isNumber = (cell: string) => /^-?\d+(?:\.\d+)?$/.test(cell.trim());
const asName = (cell: string, index: number) =>
  cell
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^(?=\d)|^_+|_+$/g, (edge) => (edge ? "" : "c")) ||
  `column_${index + 1}`;

/** Rows with a head, copied from a sheet, as a table of a database. */
export function sheetToSql(text: string, name: string): string | null {
  const rows = readCells(text);
  if (!rows || rows.length < 2) return null;
  const [head, ...body] = rows;
  const columns = head!.map(asName);
  const isAllNumbers = (index: number) =>
    body.every((row) => !row[index]?.trim() || isNumber(row[index]));
  const types = columns.map((_, index) =>
    !isAllNumbers(index)
      ? "TEXT"
      : body.some((row) => row[index]?.includes("."))
        ? "REAL"
        : "INT",
  );
  const values = body.map(
    (row) =>
      `(${columns
        .map((_, index) => {
          const cell = row[index]?.trim() ?? "";
          if (!cell) return "NULL";
          return types[index] === "TEXT"
            ? `'${cell.replaceAll("'", "''")}'`
            : cell;
        })
        .join(", ")})`,
  );
  return `CREATE TABLE ${name} (${columns
    .map((column, index) => `${column} ${types[index]}`)
    .join(", ")});\nINSERT INTO ${name} VALUES\n  ${values.join(",\n  ")};`;
}

/** Rows of a sheet as they come from the clipboard: input, then output. */
export function readSheet(
  text: string,
): { input: string; expected: string }[] | null {
  return (
    readCells(text)?.map(([input = "", expected = ""]) => ({
      input,
      expected,
    })) ?? null
  );
}

function readCells(text: string): string[][] | null {
  if (!text.includes("\t")) return null;
  const rows: string[][] = [[""]];
  let isQuoted = false;
  const put = (letter: string) => {
    const row = rows[rows.length - 1]!;
    row[row.length - 1] += letter;
  };
  const clean = text.replace(/\r\n?/g, "\n").replace(/\n$/, "");
  for (let i = 0; i < clean.length; i++) {
    const letter = clean[i]!;
    const row = rows[rows.length - 1]!;
    if (isQuoted) {
      if (letter !== '"') put(letter);
      else if (clean[i + 1] === '"') put(clean[++i]!);
      else isQuoted = false;
    } else if (letter === '"' && row[row.length - 1] === "") isQuoted = true;
    else if (letter === "\t") row.push("");
    else if (letter === "\n") rows.push([""]);
    else put(letter);
  }
  return rows.some((row) => row.length < 2) ? null : rows;
}
