import type { ReportLine } from "@tutly/utils/attendance";

/** A row as the file and the bulk import give it. */
export interface FileRow {
  Name?: unknown;
  UserEmail?: unknown;
  JoinTime?: unknown;
  LeaveTime?: unknown;
  Duration?: unknown;
}

const text = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";

/** Reports have the time on the clock where the meeting was held. */
function toMoment(value: unknown): Date | null {
  const at = value instanceof Date ? value : new Date(text(value));
  return Number.isNaN(at.getTime()) ? null : at;
}

export const toReportLines = (rows: readonly FileRow[]): ReportLine[] =>
  rows.flatMap((row) => {
    const name = text(row.Name).trim();
    if (!name) return [];
    return [
      {
        name,
        email: text(row.UserEmail),
        minutes: Math.max(0, Math.round(Number(row.Duration) || 0)),
        from: toMoment(row.JoinTime),
        to: toMoment(row.LeaveTime),
      },
    ];
  });

/** A stored moment on the viewer's clock; older uploads kept plain text. */
export function clockTime(value: unknown): string {
  const stored = text(value);
  return /^\d{4}-\d{2}-\d{2}T/.test(stored)
    ? new Date(stored).toLocaleString()
    : stored;
}
