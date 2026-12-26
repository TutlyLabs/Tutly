import type { Imported, ImportedQuestion } from "./draft";
import type { Rows } from "./table";
import type { Node } from "./xml";
import { readTable } from "./table";
import { readText } from "./text";
import { child, childrenOf, readXml, textOf } from "./xml";

type Numbering = Map<string, Map<number, { format: string; text: string }>>;

/** Which list a paragraph belongs to, because Word keeps "1." out of the text. */
function readNumbering(xml: string): Numbering {
  const root = child(readXml(xml), "numbering");
  const kinds = new Map(
    childrenOf(root, "abstractNum").map((kind) => [
      kind.attributes.abstractNumId ?? "",
      new Map(
        childrenOf(kind, "lvl").map((level) => [
          Number(level.attributes.ilvl),
          {
            format: child(level, "numFmt")?.attributes.val ?? "decimal",
            text: child(level, "lvlText")?.attributes.val ?? "%1.",
          },
        ]),
      ),
    ]),
  );
  return new Map(
    childrenOf(root, "num").flatMap((num) => {
      const kind = kinds.get(child(num, "abstractNumId")?.attributes.val ?? "");
      return kind && num.attributes.numId
        ? [[num.attributes.numId, kind] as const]
        : [];
    }),
  );
}

const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"];

function countAs(format: string, count: number): string {
  const letter = String.fromCharCode(96 + ((count - 1) % 26) + 1);
  if (format === "lowerLetter") return letter;
  if (format === "upperLetter") return letter.toUpperCase();
  if (format === "lowerRoman") return ROMAN[count - 1] ?? String(count);
  if (format === "upperRoman")
    return (ROMAN[count - 1] ?? String(count)).toUpperCase();
  return String(count);
}

interface Line {
  text: string;
  /** All of it bold, underlined, coloured or highlighted. */
  isMarked: boolean;
  hasPicture: boolean;
}

function readRun(run: Node): string {
  return run.children
    .map((part) => {
      if (part.name === "t") return textOf(part);
      if (part.name === "tab") return "\t";
      if (part.name === "br" || part.name === "cr") return "\n";
      if (part.name === "noBreakHyphen") return "-";
      return "";
    })
    .join("");
}

const isOn = (node: Node | undefined) =>
  node !== undefined &&
  !["0", "false", "none"].includes(node.attributes.val ?? "");

function isMarkedRun(run: Node): boolean {
  const style = child(run, "rPr");
  const color = child(style, "color")?.attributes.val?.toLowerCase();
  const fill = child(style, "shd")?.attributes.fill?.toLowerCase();
  return (
    isOn(child(style, "b")) ||
    isOn(child(style, "u")) ||
    isOn(child(style, "highlight")) ||
    (color !== undefined && !["auto", "000000"].includes(color)) ||
    (fill !== undefined && !["auto", "ffffff"].includes(fill))
  );
}

function runsOf(node: Node): Node[] {
  return node.children.flatMap((item) => {
    if (item.name === "r") return [item];
    // The words of a deleted change stay in the file.
    if (item.name === "del" || item.name === "pPr") return [];
    return runsOf(item);
  });
}

const has = (node: Node, names: string[]): boolean =>
  names.includes(node.name) || node.children.some((item) => has(item, names));

function readParagraph(
  paragraph: Node,
  numbering: Numbering,
  counts: Map<string, number[]>,
): Line {
  const runs = runsOf(paragraph);
  const written = runs.filter((run) => readRun(run).trim());
  const text = runs.map(readRun).join("");
  const formula = has(paragraph, ["oMath"])
    ? ` ${textOf(paragraph.children.find((item) => has(item, ["oMath"])))}`
    : "";

  let mark = "";
  const list = child(child(paragraph, "pPr"), "numPr");
  const id = child(list, "numId")?.attributes.val;
  const level = Number(child(list, "ilvl")?.attributes.val ?? 0);
  const style = id ? numbering.get(id)?.get(level) : undefined;
  if (id && style && style.format !== "bullet" && (text + formula).trim()) {
    const count = counts.get(id) ?? [];
    count[level] = (count[level] ?? 0) + 1;
    count.length = level + 1;
    counts.set(id, count);
    mark = `${style.text.replace(/%(\d)/g, (_, place: string) => {
      const at = Number(place) - 1;
      const format = numbering.get(id)?.get(at)?.format ?? "decimal";
      return countAs(format, count[at] ?? 1);
    })} `;
  }
  return {
    text: mark + text + formula,
    isMarked: written.length > 0 && written.every(isMarkedRun),
    hasPicture: has(paragraph, ["drawing", "pict", "object"]),
  };
}

const OPTION = /^\s*\(?([A-Ja-j])(?:\s*[.)\]]\s*|\t+)\S/;

/** A star before the one option that looks different from the others. */
function markOptions(lines: Line[]): string[] {
  const texts = lines.map((line) => line.text);
  for (let from = 0; from < lines.length; from++) {
    if (!/^\s*\(?a(?:\s*[.)\]]|\t)/i.test(texts[from]!)) continue;
    let to = from;
    while (to < lines.length && OPTION.test(texts[to]!)) to++;
    const marked = lines.slice(from, to).filter((line) => line.isMarked);
    if (marked.length > 0 && marked.length < to - from)
      for (const line of marked) {
        const at = lines.indexOf(line);
        texts[at] = `*${texts[at]!.trim()}`;
      }
    from = to - 1;
  }
  return texts;
}

/** Word keeps a document as XML inside a ZIP. These are two of its files. */
export function readDocx(
  documentXml: string,
  numberingXml: string | null,
): Imported {
  const body = child(child(readXml(documentXml), "document"), "body");
  const numbering = numberingXml ? readNumbering(numberingXml) : new Map();
  const counts = new Map<string, number[]>();
  const parts: Imported[] = [];
  let lines: Line[] = [];
  let tables = 0;

  const endText = () => {
    if (lines.some((line) => line.text.trim()))
      parts.push(readText(markOptions(lines).join("\n")));
    lines = [];
  };
  for (const block of body?.children ?? []) {
    if (block.name === "p") {
      const line = readParagraph(block, numbering, counts);
      lines.push(
        line.hasPicture
          ? { ...line, text: `${line.text} ${PICTURE}`.trim() }
          : line,
      );
    } else if (block.name === "tbl") {
      const rows: Rows = childrenOf(block, "tr").map((row) =>
        childrenOf(row, "tc").map((cell) =>
          childrenOf(cell, "p")
            .map((paragraph) => {
              const line = readParagraph(paragraph, numbering, counts);
              return line.hasPicture
                ? `${line.text} ${PICTURE}`.trim()
                : line.text;
            })
            .join("\n")
            .trim(),
        ),
      );
      const table = readTable(rows, `Table ${tables + 1}, row`);
      const isAboutQuestions =
        table.questions.length > 0 &&
        !table.questions[0]!.problems.some((problem) =>
          problem.startsWith("The first row has to name"),
        );
      if (isAboutQuestions) {
        endText();
        parts.push(table);
      } else
        for (const row of rows)
          lines.push({
            text: row.join("   ").trim(),
            isMarked: false,
            hasPicture: false,
          });
      tables += 1;
    }
  }
  endText();
  return {
    questions: parts.flatMap((part) => part.questions).map(notePicture),
    skipped: parts.flatMap((part) => part.skipped),
  };
}

/** Stands in the text until the question is made, then becomes a note. */
export const PICTURE = "[picture]";

export function notePicture(item: ImportedQuestion): ImportedQuestion {
  if (!JSON.stringify(item).includes(PICTURE)) return item;
  const without = JSON.stringify(item)
    .split(` ${PICTURE}`)
    .join("")
    .split(PICTURE)
    .join("");
  const { notes, ...rest } = JSON.parse(without) as ImportedQuestion;
  return {
    ...rest,
    notes: [...notes, "Has a picture. Please add it to the question"],
  };
}
