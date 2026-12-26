import type { Imported } from "./draft";
import { readQuizXml } from "./quiz-xml";
import { readCells, readTable } from "./table";
import { readText } from "./text";

export type {
  Difficulty,
  Imported,
  ImportedQuestion,
  NewQuestion,
  Repair,
} from "./draft";
export { asText, checkAgain } from "./draft";
export { readDocx } from "./docx";
export { fromHtml, readQuizXml } from "./quiz-xml";
export { readCells, readTable, type Rows } from "./table";
export { readText } from "./text";

const wrong = (problem: string): Imported => ({
  questions: [
    {
      where: "File",
      beginning: "",
      question: null,
      problems: [problem],
      notes: [],
    },
  ],
  skipped: [],
});

/** The lines of a sheet have the same number of cells, sentences do not. */
function looksLikeCells(content: string): boolean {
  const lines = content.split(/\r?\n/).filter((line) => line.trim());
  const first = lines[0] ?? "";
  const tabs = first.split("\t").length - 1;
  if (tabs >= 2)
    return (
      lines.filter((line) => line.includes("\t")).length > lines.length / 2
    );
  return /^[^\n]*\bquestion\b[^\n]*[,;][^\n]*[,;]/i.test(first);
}

/** Whatever a teacher pastes: text, cells of a sheet, CSV or an XML export. */
export function readPasted(content: string): Imported {
  if (/<quiz[\s>]/.test(content.slice(0, 2_000))) return readQuizXml(content);
  if (looksLikeCells(content)) {
    const rows = readCells(content);
    return Array.isArray(rows) ? readTable(rows) : wrong(rows.problem);
  }
  return readText(content);
}
