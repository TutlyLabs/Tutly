export type Use = "username" | "name" | "email" | "none";
export type Cells = readonly (readonly string[])[];

export interface List {
  /** The names of the columns, when the first row has them. */
  head: readonly string[] | null;
  rows: Cells;
  uses: Use[];
}

export interface ListRow {
  /** As counted in the sheet, with the names of the columns as row 1. */
  row: number;
  username: string;
  name: string;
  email: string;
}

const tidy = (cell: unknown) =>
  typeof cell === "string" || typeof cell === "number"
    ? String(cell).replace(/\s+/g, " ").trim()
    : "";

/** Every row with the same number of cells, without empty columns at the end. */
function evenly(rows: readonly (readonly unknown[])[]): string[][] {
  const texts = rows.map((row) => Array.from(row, tidy));
  const width = Math.max(
    0,
    ...texts.map((row) => row.reduce((n, cell, i) => (cell ? i + 1 : n), 0)),
  );
  return texts.map((row) =>
    Array.from({ length: width }, (_, i) => row[i] ?? ""),
  );
}

/** One line of a text, where a quoted cell may hold the separator. */
function cellsIn(line: string, separator: string) {
  const cells: string[] = [];
  let cell = "";
  let isQuoted = false;
  for (const letter of line) {
    if (letter === '"') isQuoted = !isQuoted;
    else if (letter === separator && !isQuoted) {
      cells.push(cell);
      cell = "";
    } else cell += letter;
  }
  return [...cells, cell];
}

/** What was pasted: from a sheet with tabs, or typed with commas. */
export function cellsOfText(text: string): string[][] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
  const separator =
    ["\t", ";", ","].find(
      (one) =>
        lines.filter((line) => line.includes(one)).length * 2 > lines.length,
    ) ?? "\t";
  return evenly(lines.map((line) => cellsIn(line, separator)));
}

const NOT_THEIRS =
  /father|mother|parent|guardian|course|branch|dep(ar)?t|school|college|mentor|section|group/i;
const USE_OF: [Use, RegExp][] = [
  ["email", /mail/i],
  ["name", /name|^student$/i],
  [
    "username",
    /roll|reg|admission|enrol|usn|htno|hall ?ticket|username|student ?id|staff ?id|emp(loyee)? ?id|\bid\b|number|\bno\b/i,
  ],
];
const COUNTER = /^(s|sl|sr|serial)[. ]*no/i;

const useOfTitle = (title: string): Use =>
  COUNTER.test(title) || NOT_THEIRS.test(title)
    ? "none"
    : (USE_OF.find(([, pattern]) => pattern.test(title))?.[0] ?? "none");

const share = (cells: readonly string[], test: (cell: string) => boolean) => {
  const filled = cells.filter(Boolean);
  return filled.length === 0 ? 0 : filled.filter(test).length / filled.length;
};
const isCounter = (cells: readonly string[]) =>
  cells.length > 1 && cells.every((cell, i) => cell === String(i + 1));

function useOfCells(cells: readonly string[]): Use {
  if (isCounter(cells)) return "none";
  if (share(cells, (cell) => cell.includes("@")) > 0.5) return "email";
  if (share(cells, (cell) => /^\S*\d\S*$/.test(cell) && cell.length > 2) > 0.7)
    return "username";
  return share(cells, (cell) => /^[\p{L} .'-]{3,}$/u.test(cell)) > 0.7
    ? "name"
    : "none";
}

/** A first name and a last name may stand in two columns, all else only once. */
function onlyOnce(uses: readonly Use[], titles: readonly string[] | null) {
  const parts = /first|last|given|sur|family|middle/i;
  const seen = new Set<Use>();
  return uses.map((use, i): Use => {
    const isPart = use === "name" && parts.test(titles?.[i] ?? "");
    if (use === "none" || (seen.has(use) && !isPart)) return "none";
    seen.add(use);
    return use;
  });
}

const columnsOf = (rows: Cells) =>
  Array.from({ length: rows[0]?.length ?? 0 }, (_, i) =>
    rows.map((row) => row[i]!),
  );

/** Finds the first row with names of columns, and guesses what is in each. */
export function readList(cells: readonly (readonly unknown[])[]): List | null {
  // Sheets often begin with the name of the school in one cell.
  const rows = evenly(cells).filter((row) => row.some(Boolean));
  const start = rows.findIndex((row) => row.filter(Boolean).length > 1);
  const from = rows.slice(Math.max(0, start));
  if (from.length === 0) return null;

  const [first] = from;
  const titles = first!.map(useOfTitle);
  const hasHead =
    titles.some((use) => use !== "none") &&
    !first!.some((cell) => cell.includes("@") || /\d{2}/.test(cell));
  const body = hasHead ? from.slice(1) : from;
  if (body.length === 0) return null;
  const found = columnsOf(body).map(useOfCells);
  const uses = found.map((use, i) => {
    if (!hasHead) return use;
    // A column called "No" that holds 1, 2, 3 is only a counter.
    return isCounter(columnsOf(body)[i]!) ? "none" : titles[i]!;
  });
  // A title nobody could read is better than no column at all.
  for (const needed of ["username", "name", "email"] as const) {
    if (uses.includes(needed)) continue;
    const other = found.findIndex(
      (use, i) =>
        use === needed &&
        uses[i] === "none" &&
        !(hasHead && NOT_THEIRS.test(first![i]!)),
    );
    if (other >= 0) uses[other] = needed;
  }
  return {
    head: hasHead ? first! : null,
    rows: body,
    uses: onlyOnce(uses, hasHead ? first! : null),
  };
}

export function rowsOf({ head, rows, uses }: List): ListRow[] {
  const cellOf = (row: readonly string[], wanted: Use) =>
    row
      .filter((_, i) => uses[i] === wanted)
      .filter(Boolean)
      .join(" ");
  return rows.map((row, index) => ({
    row: index + (head ? 2 : 1),
    username: cellOf(row, "username").replace(/\s+/g, ""),
    name: cellOf(row, "name"),
    email: cellOf(row, "email").replace(/\s+/g, ""),
  }));
}
