import type { Draft, Imported } from "./draft";
import { newDraft, plainKey, readChosen, toQuestion } from "./draft";

/** Rows of a sheet as text, the first one is row 1. */
export type Rows = string[][];

type Field = Exclude<
  keyof Draft,
  "where" | "number" | "options" | "pairs" | "columns" | "notes"
>;

const NAMES: Record<Field, string> = {
  text: "question questions questiontext questiontitle questionstatement prompt statement problem title",
  type: "type questiontype kind category",
  answer:
    "answer answers ans correct correctanswer correctanswers correctoption correctoptions correctchoice rightanswer rightoption key answerkey",
  explanation:
    "explanation why reason solution feedback rationale generalfeedback",
  points: "marks mark points point score weightage maxmarks",
  subject: "subject course paper",
  topic: "topic unit module chapter section lesson tag tags",
  difficulty: "difficulty difficultylevel",
  outcome: "co cos courseoutcome outcome learningoutcome",
  level: "level bl btl bloom bloomslevel bloomlevel blooms kl",
};
const FIELDS: Record<string, Field> = {};
for (const [field, names] of Object.entries(NAMES))
  for (const name of names.split(" ")) FIELDS[name] = field as Field;

const CODE_NAMES = new Set(["code", "program", "snippet", "codesnippet"]);
const OPTION_NAME =
  /^\s*(?:(?:options?|opt|choices?|answer\s*option|distractor)\s*[-_.:]?\s*\(?([a-j]|\d{1,2})\)?|\(?([a-j])\)?)\s*$/i;

interface Columns {
  fields: Partial<Record<Field, number>>;
  options: number[];
  code: number | null;
}

function readHeader(cells: string[]): Columns | null {
  const columns: Columns = { fields: {}, options: [], code: null };
  cells.forEach((cell, index) => {
    const name = plainKey(cell);
    const field = FIELDS[name];
    if (OPTION_NAME.test(cell)) columns.options.push(index);
    else if (CODE_NAMES.has(name)) columns.code = index;
    else if (field && columns.fields[field] === undefined)
      columns.fields[field] = index;
  });
  const { text, ...others } = columns.fields;
  const known = Object.keys(others).length + columns.options.length;
  return text !== undefined && known > 0 ? columns : null;
}

/** A sheet without a first line that names the columns. */
function guessColumns(rows: Rows): Columns | null {
  const width = Math.max(...rows.map((row) => row.length));
  const filled = (column: number) =>
    rows.map((row) => (row[column] ?? "").trim()).filter(Boolean);
  const share = (
    column: number,
    fits: (cell: string, row: string[]) => boolean,
  ) =>
    rows.filter((row) => fits((row[column] ?? "").trim(), row)).length /
    rows.length;
  const isNumber = (column: number) =>
    share(column, (cell) => /^\d{1,3}[.)]?$/.test(cell)) > 0.9;

  const first = isNumber(0) && width > 2 ? 1 : 0;
  for (let answer = width - 1; answer > first + 2; answer--) {
    const options = Array.from(
      { length: answer - first - 1 },
      (_, index) => first + 1 + index,
    );
    const fits = share(answer, (cell, row) => {
      const texts = options.map((column) => row[column] ?? "");
      return cell !== "" && readChosen(cell, texts) !== null;
    });
    if (fits > 0.7 && filled(first).length > rows.length * 0.9)
      return { fields: { text: first, answer }, options, code: null };
  }
  return null;
}

const NO_HEADER =
  'The first row has to name the columns: "Question", "Option A", "Option B", "Answer"';

/** "Stack = Last in, first out" in an option column of a match. */
const PAIR = /^(.+?)\s*(?:=>|->|→|=|\s[-–:]\s)\s*(.+)$/;

export function readTable(rows: Rows, name = "Row"): Imported {
  const used = rows
    .map((cells, index) => ({ cells, row: index + 1 }))
    .filter(({ cells }) => cells.some((cell) => cell.trim()));
  if (used.length === 0) return { questions: [], skipped: [] };

  // A title or the name of the college often stands above the columns.
  const headerAt = used
    .slice(0, 15)
    .findIndex(({ cells }) => readHeader(cells));
  const header = headerAt >= 0 ? readHeader(used[headerAt]!.cells) : null;
  const columns = header ?? guessColumns(used.map(({ cells }) => cells));
  const above = header ? used.slice(0, headerAt) : [];
  const skipped = above.map(({ cells, row }) => ({
    where: `${name} ${row}`,
    text: cells.filter((cell) => cell.trim()).join(" "),
  }));
  if (!columns) {
    const { cells, row } = used[0]!;
    return {
      questions: [
        {
          where: `${name} ${row}`,
          beginning: cells.join(" ").trim().slice(0, 120),
          question: null,
          problems: [NO_HEADER],
          notes: [],
        },
      ],
      skipped: [],
    };
  }

  const questions = used
    .slice(header ? headerAt + 1 : 0)
    // The columns are named again on every page of a printed list.
    .filter(({ cells }) => !header || readHeader(cells) === null)
    .map(({ cells, row }) => {
      const read = (field: Field) => {
        const column = columns.fields[field];
        return column === undefined ? "" : (cells[column] ?? "").trim();
      };
      const draft = newDraft(`${name} ${row}`);
      for (const field of Object.keys(columns.fields) as Field[])
        draft[field] = read(field);
      draft.text = draft.text.replace(/^(?:Q\s*\.?\s*)?\d{1,3}\s*[.)]\s+/i, "");
      const code = columns.code === null ? "" : (cells[columns.code] ?? "");
      if (code.trim())
        draft.text += `\n\`\`\`\n${code.replace(/^\n+|\s+$/g, "")}\n\`\`\``;

      const options = columns.options.map((column) =>
        (cells[column] ?? "").trim(),
      );
      while (options.length > 0 && !options[options.length - 1]) options.pop();
      const pairs = options.map((option) => PAIR.exec(option));
      const isMatch = /^match/i.test(draft.type ?? "");
      if (isMatch && options.length > 0 && pairs.every(Boolean))
        draft.pairs = pairs.map((pair) => [pair![1]!, pair![2]!]);
      else draft.options = options.map((text) => ({ text }));
      return toQuestion(draft);
    });
  return { questions, skipped };
}

/** Splits a CSV file, or cells that were copied from a sheet. */
export function readCells(content: string): Rows | { problem: string } {
  const text = content.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const start = text.split("\n").slice(0, 5).join("\n");
  const count = (separator: string) => start.split(separator).length;
  const separator = ["\t", ",", ";"].reduce((best, candidate) =>
    count(candidate) > count(best) ? candidate : best,
  );
  const rows: Rows = [];
  let cells: string[] = [];
  let cell = "";
  let quotedIn: number | null = null;
  for (let index = 0; index < text.length; index++) {
    const char = text[index]!;
    if (quotedIn !== null) {
      if (char !== '"') cell += char;
      else if (text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else quotedIn = null;
    } else if (char === '"' && !cell.trim()) {
      quotedIn = rows.length + 1;
      cell = "";
    } else if (char === separator) {
      cells.push(cell);
      cell = "";
    } else if (char === "\n") {
      rows.push([...cells, cell]);
      cells = [];
      cell = "";
    } else cell += char;
  }
  if (quotedIn !== null)
    return { problem: `A quotation mark in row ${quotedIn} is never closed` };
  if (cell || cells.length > 0) rows.push([...cells, cell]);
  return rows;
}
