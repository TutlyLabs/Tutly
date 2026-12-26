import { dayKeyOf } from "@tutly/utils/engagement";

import { toCsv } from "./csv";

export const fileName = (title: string, ending: string) =>
  `${title.replace(/[^\p{L}\p{N}]+/gu, "-")}-${dayKeyOf(new Date())}.${ending}`;

/** Gives the rows to the person as a file for a spreadsheet. */
export function saveCsvFile(title: string, rows: Parameters<typeof toCsv>[0]) {
  // The mark at the start tells a sheet that names are in UTF-8.
  const text = `\uFEFF${toCsv(rows)}`;
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName(title, "csv");
  link.click();
  URL.revokeObjectURL(url);
}
