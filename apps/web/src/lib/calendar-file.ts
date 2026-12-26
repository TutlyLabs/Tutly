import { addDays, dayKeyOf } from "@tutly/utils/engagement";

/** One thing for a calendar app. */
export interface CalendarEntry {
  /** Stays the same, so that adding it again changes it and adds no second. */
  id: string;
  title: string;
  start: Date;
  /** Without one it is a moment. For whole days, the last of them. */
  end: Date | null;
  wholeDays?: boolean;
  text?: string;
  url?: string;
}

const LINE_BYTES = 75;

const stamp = (date: Date) =>
  date.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
const day = (key: string) => key.replaceAll("-", "");

const escape = (text: string) =>
  text.replace(/[\\;,]/g, (sign) => `\\${sign}`).replace(/\r?\n/g, "\\n");

/** Lines are cut by bytes, and never inside a letter. */
function fold(line: string) {
  const encoder = new TextEncoder();
  let bytes = 0;
  let folded = "";
  for (const letter of line) {
    const size = encoder.encode(letter).length;
    if (bytes + size > LINE_BYTES) {
      folded += "\r\n ";
      bytes = 1;
    }
    folded += letter;
    bytes += size;
  }
  return folded;
}

/** The text of an .ics file, which every calendar app opens. */
export function calendarFile(
  entries: readonly CalendarEntry[],
  now = new Date(),
) {
  const lines = entries.flatMap((entry) => {
    const { id, title, start, end, wholeDays, text, url } = entry;
    const times = wholeDays
      ? [
          `DTSTART;VALUE=DATE:${day(dayKeyOf(start))}`,
          `DTEND;VALUE=DATE:${day(addDays(dayKeyOf(end ?? start), 1))}`,
        ]
      : [`DTSTART:${stamp(start)}`, ...(end ? [`DTEND:${stamp(end)}`] : [])];
    return [
      "BEGIN:VEVENT",
      `UID:${id}`,
      `DTSTAMP:${stamp(now)}`,
      ...times,
      `SUMMARY:${escape(title)}`,
      ...(text ? [`DESCRIPTION:${escape(text)}`] : []),
      ...(url ? [`URL:${url}`] : []),
      "END:VEVENT",
    ];
  });
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Tutly//Schedule//EN",
    "CALSCALE:GREGORIAN",
    ...lines,
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}

export function calendarDataUrl(entries: readonly CalendarEntry[]) {
  const bytes = new TextEncoder().encode(calendarFile(entries));
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte));
  return `data:text/calendar;charset=utf-8;base64,${btoa(binary.join(""))}`;
}
