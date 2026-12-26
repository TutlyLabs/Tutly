/** "+91 90000 00001" and "-5" are read as numbers, which does no harm. */
const PLAIN_NUMBER = /^[+-][\d\s().-]+$/;

const textOf = (value: unknown) => {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  return typeof value === "object" ? JSON.stringify(value) : String(value);
};

/** Quotes what needs it, and stops a sheet from running a name as a formula. */
function cellOf(value: unknown) {
  const text = textOf(value);
  const isFormula =
    typeof value !== "number" &&
    /^[=+\-@\t\r]/.test(text) &&
    !PLAIN_NUMBER.test(text);
  const safe = isFormula ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export const toCsv = (rows: readonly (readonly unknown[])[]) =>
  rows.map((row) => row.map(cellOf).join(",")).join("\r\n");

export function downloadCsv(
  fileName: string,
  rows: readonly (readonly unknown[])[],
) {
  // The mark at the start tells a sheet that names are in UTF-8.
  const url = URL.createObjectURL(
    new Blob([`\uFEFF${toCsv(rows)}`], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
