import { loadWithRetry } from "@/lib/load-with-retry";

const loadSheets = () => loadWithRetry(() => import("xlsx"));

/** What a file input accepts when it asks for a sheet. */
export const SHEET_FILES = ".xlsx,.xls,.ods,.csv,.tsv,.txt";

/** The rows of the first sheet. */
export async function readSheet(file: File) {
  const { read, utils } = await loadSheets();
  const book = read(await file.arrayBuffer(), { raw: true });
  const sheet = book.Sheets[book.SheetNames[0] ?? ""];
  return sheet
    ? utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true })
    : [];
}

type Cell = string | number | null;

/** Saves an Excel file. The first row has the names of the columns. */
export async function saveSheet(
  fileName: string,
  title: string,
  rows: readonly (readonly Cell[])[],
  widths: readonly number[],
) {
  const { utils, writeFile } = await loadSheets();
  const sheet = utils.aoa_to_sheet(rows.map((row) => [...row]));
  sheet["!cols"] = widths.map((wch) => ({ wch }));
  const book = utils.book_new();
  utils.book_append_sheet(book, sheet, title);
  writeFile(book, `${fileName}.xlsx`);
}
