type Cell = string | number | null;

/** Quotes what needs it, and stops a sheet from running a name as a formula. */
function cellOf(value: Cell) {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const toCsv = (rows: readonly (readonly Cell[])[]) =>
  rows.map((row) => row.map(cellOf).join(",")).join("\r\n");
