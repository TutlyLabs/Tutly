import type { ReportFile } from "./upload";
import { readTable } from "./read-table";

/** The file stays on this computer; only what was matched is sent later. */
async function readFile(file: File, id: string): Promise<ReportFile> {
  try {
    const { read, utils } = await import("xlsx");
    const book = read(await file.arrayBuffer(), { raw: true });
    const sheet = book.Sheets[book.SheetNames[0] ?? ""];
    const cells = sheet
      ? utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false })
      : [];
    return { id, name: file.name, report: readTable(cells) };
  } catch {
    return { id, name: file.name, report: null };
  }
}

/** One after the other, so that the page can show how far it is. */
export async function readFiles(
  files: readonly File[],
  onProgress: (done: number) => void,
): Promise<ReportFile[]> {
  const read: ReportFile[] = [];
  for (const [index, file] of files.entries()) {
    read.push(await readFile(file, `${index} ${file.name}`));
    onProgress(read.length);
  }
  return read.sort(
    (a, b) =>
      (a.report?.start?.getTime() ?? Infinity) -
      (b.report?.start?.getTime() ?? Infinity),
  );
}
