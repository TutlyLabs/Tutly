import type { Imported, Rows } from "@tutly/utils/papers/import";
import { readDocx, readPasted, readTable } from "@tutly/utils/papers/import";

import { loadWithRetry } from "@/lib/load-with-retry";

export const QUESTION_FILES = ".docx,.xlsx,.xls,.csv,.txt,.xml,.zip";
const MOST_BYTES = 20 * 1024 * 1024;
/** A small archive can hide a huge file. */
const MOST_UNPACKED = 60 * 1024 * 1024;

const nothing = (problem: string): Imported => ({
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

const endingOf = (name: string) =>
  name.slice(name.lastIndexOf(".") + 1).toLowerCase();

async function unpack(bytes: Uint8Array, wants: (name: string) => boolean) {
  const { unzipSync, strFromU8 } = await loadWithRetry(() => import("fflate"));
  let size = 0;
  const files = unzipSync(bytes, {
    filter: ({ name, originalSize }) => {
      if (!wants(name)) return false;
      size += originalSize;
      return size <= MOST_UNPACKED;
    },
  });
  return { files, textOf: (file: Uint8Array) => strFromU8(file) };
}

async function readSheet(bytes: Uint8Array): Promise<Imported> {
  const XLSX = await loadWithRetry(() => import("xlsx"));
  const book = XLSX.read(bytes, { type: "array" });
  const sheets = book.SheetNames.flatMap((name) => {
    const sheet = book.Sheets[name];
    if (!sheet) return [];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      // As the teacher sees it: 0.5 and not 0.500000001, dates as written.
      raw: false,
      defval: "",
      blankrows: true,
    });
    const cells: Rows = rows.map((row) => row.map((cell) => String(cell)));
    return cells.some((row) => row.some((cell) => cell.trim()))
      ? [{ name, cells }]
      : [];
  });
  if (sheets.length === 0) return nothing("This file is empty");
  const read = sheets.map(({ name, cells }) =>
    readTable(cells, sheets.length > 1 ? `${name}, row` : "Row"),
  );
  // A second sheet is often something else, such as a list of students.
  const useful = read.filter(({ questions }) =>
    questions.some(({ question }) => question !== null),
  );
  return join(useful.length > 0 ? useful : read.slice(0, 1));
}

async function readWord(bytes: Uint8Array): Promise<Imported> {
  const { files, textOf } = await unpack(
    bytes,
    (name) => name === "word/document.xml" || name === "word/numbering.xml",
  );
  const document = files["word/document.xml"];
  const numbering = files["word/numbering.xml"];
  return document
    ? readDocx(textOf(document), numbering ? textOf(numbering) : null)
    : nothing("This is not a Word document");
}

const join = (parts: Imported[]): Imported => ({
  questions: parts.flatMap(({ questions }) => questions),
  skipped: parts.flatMap(({ skipped }) => skipped),
});

const READABLE = new Set(["docx", "xlsx", "xls", "csv", "txt", "xml"]);

async function readArchive(bytes: Uint8Array): Promise<Imported> {
  const { files } = await unpack(
    bytes,
    (name) =>
      READABLE.has(endingOf(name)) &&
      !name.startsWith("__MACOSX/") &&
      !/(?:^|\/)[.~]/.test(name),
  );
  const names = Object.keys(files).sort();
  if (names.length === 0)
    return nothing("There is no file with questions in this archive");
  const parts: Imported[] = [];
  for (const name of names) {
    const part = await readBytes(name, files[name]!);
    const file = name.slice(name.lastIndexOf("/") + 1);
    const inFile = <T extends { where: string }>(item: T): T => ({
      ...item,
      where:
        names.length > 1 ? `${file}, ${item.where.toLowerCase()}` : item.where,
    });
    parts.push({
      questions: part.questions.map(inFile),
      skipped: part.skipped.map(inFile),
    });
  }
  return join(parts);
}

function readBytes(name: string, bytes: Uint8Array): Promise<Imported> {
  switch (endingOf(name)) {
    case "docx":
      return readWord(bytes);
    case "xlsx":
    case "xls":
      return readSheet(bytes);
    case "zip":
      return readArchive(bytes);
    case "csv":
    case "txt":
    case "xml":
      return Promise.resolve(readPasted(new TextDecoder().decode(bytes)));
    case "doc":
      return Promise.resolve(
        nothing(
          "This is an old Word file. Save it as .docx, or paste its text",
        ),
      );
    case "pdf":
      return Promise.resolve(
        nothing(
          "A PDF cannot be read here. Open it, copy its text and paste it",
        ),
      );
    default:
      return Promise.resolve(
        nothing("Word, Excel, CSV, text, XML and ZIP files can be read"),
      );
  }
}

/** Reads a file of questions in the browser. It never leaves the device. */
export async function readQuestionFile(file: File): Promise<Imported> {
  if (file.size > MOST_BYTES) return nothing("This file is larger than 20 MB");
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const imported = await readBytes(file.name, bytes);
    return imported.questions.length > 0
      ? imported
      : { ...nothing("No question was found"), skipped: imported.skipped };
  } catch {
    return nothing("This file cannot be opened. It may be damaged");
  }
}
