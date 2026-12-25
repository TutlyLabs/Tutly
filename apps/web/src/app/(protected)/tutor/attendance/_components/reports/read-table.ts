import type { ReportLine } from "@tutly/utils/attendance";

/** The cells of a file as text, row by row. */
export type Cells = readonly (readonly unknown[])[];

export interface MeetingReport {
  /** When the meeting began; `null` when the file has no times. */
  start: Date | null;
  lines: ReportLine[];
}

const COLUMNS = {
  name: /^(full |participant )?name/i,
  email: /e-?mail/i,
  from: /^join/i,
  to: /^leave/i,
  minutes: /duration|minutes/i,
};
type Column = keyof typeof COLUMNS;

const text = (cell: unknown) =>
  typeof cell === "string" || typeof cell === "number"
    ? String(cell).trim()
    : "";

function columnsOf(row: readonly unknown[]) {
  const names = row.map(text);
  const find = (column: Column) =>
    names.findIndex((name) => COLUMNS[column].test(name));
  return {
    name: find("name"),
    email: find("email"),
    from: find("from"),
    to: find("to"),
    minutes: find("minutes"),
  };
}

const STAMP =
  /^(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4})[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]m)?/i;

/** Exports write the month first, unless one of the days cannot be a month. */
const isDayFirst = (stamps: readonly string[]) =>
  stamps.some((stamp) => {
    const [, first] = STAMP.exec(stamp) ?? [];
    return first !== undefined && first.length <= 2 && Number(first) > 12;
  });

/** Meetings are held in India, whatever the clock of this computer says. */
function toMoment(stamp: string, dayFirst: boolean): Date | null {
  const match = STAMP.exec(stamp);
  if (!match) return null;
  const [a, b, c, hour, minute, second = "0"] = match.slice(1, 7);
  const [year, month, day] =
    a!.length === 4 ? [a, b, c] : dayFirst ? [c, b, a] : [c, a, b];
  const half = match[7]?.toLowerCase();
  const hours = half
    ? (Number(hour) % 12) + (half === "pm" ? 12 : 0)
    : Number(hour);
  const pad = (value: string | number | undefined) =>
    String(value).padStart(2, "0");
  const fullYear = year!.length === 2 ? `20${year}` : year;
  const at = new Date(
    `${fullYear}-${pad(month)}-${pad(day)}T${pad(hours)}:${pad(minute)}:${pad(second)}+05:30`,
  );
  return Number.isNaN(at.getTime()) ? null : at;
}

/** Reads the list of participants, wherever it starts. `null`: there is none. */
export function readTable(cells: Cells): MeetingReport | null {
  const headWith = (column: Column) =>
    cells.findIndex((row) => {
      const found = columnsOf(row);
      return found.name >= 0 && found[column] >= 0;
    });
  const timed = headWith("from");
  const head = timed >= 0 ? timed : headWith("minutes");
  if (head < 0) return null;
  const at = columnsOf(cells[head]!);
  const cell = (row: readonly unknown[], column: Column) =>
    at[column] < 0 ? "" : text(row[at[column]]);

  const rows = cells.slice(head + 1).filter((row) => cell(row, "name"));
  const dayFirst = isDayFirst(
    rows.flatMap((row) => [cell(row, "from"), cell(row, "to")]),
  );
  const lines = rows.map((row): ReportLine => {
    const from = toMoment(cell(row, "from"), dayFirst);
    const to = toMoment(cell(row, "to"), dayFirst);
    const stayed =
      from && to ? (to.getTime() - from.getTime()) / 60_000 : Number.NaN;
    const reported = Number(cell(row, "minutes") || Number.NaN);
    const minutes = Number.isFinite(reported) ? reported : stayed;
    return {
      name: cell(row, "name"),
      email: cell(row, "email") || null,
      minutes: Math.max(0, Math.round(minutes) || 0),
      from,
      to,
    };
  });
  if (lines.length === 0) return null;
  const first = Math.min(
    ...lines.flatMap(({ from }) => (from ? [from.getTime()] : [])),
  );
  return { start: Number.isFinite(first) ? new Date(first) : null, lines };
}
