/** What the page of the student reports. */
export const REPORTED = [
  "left",
  "returned",
  "leftFullScreen",
  "paste",
  "offline",
] as const;

export type LogKind =
  | (typeof REPORTED)[number]
  | "started"
  | "reopened"
  | "otherDevice"
  | "waitsForTeacher"
  | "otherNetwork"
  | "handedIn"
  | "timeOver"
  | "lateAnswers"
  | "countedLate"
  | "leftOutLate"
  | "moreTime"
  | "letIn"
  | "ended";

export type Device = "computer" | "tablet" | "phone";

/** From what the browser says about itself. */
export function deviceOf(userAgent: string | null): Device {
  if (/ipad|tablet|(?:android(?!.*mobile))/i.test(userAgent ?? ""))
    return "tablet";
  return /iphone|ipod|android|mobile/i.test(userAgent ?? "")
    ? "phone"
    : "computer";
}

/** One line of what happened. Shown to staff and to the student. */
export interface LogEntry {
  at: string;
  kind: LogKind;
  /** Away or offline for so long. */
  seconds?: number;
  /** Letters pasted. */
  length?: number;
  /** So many answers came after the end. */
  answers?: number;
  /** What it was opened on. */
  device?: Device;
  isBlocked?: boolean;
  /** Its number in the student's own order. */
  question?: number;
  minutes?: number;
  /** The name of the member of staff who did it. */
  by?: string;
}

function duration(seconds: number): string {
  if (seconds < 60) return `${seconds} ${seconds === 1 ? "second" : "seconds"}`;
  const minutes = Math.round(seconds / 60);
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

/** Plain facts, never a judgement. */
export function describeEntry(entry: LogEntry): string {
  const { kind, seconds = 0, length = 0, minutes = 0, by, question } = entry;
  const { answers = 0, device } = entry;
  const on = device ? ` on a ${device}` : "";
  const from = by ? ` by ${by}` : "";
  const at = question ? ` in question ${question}` : "";
  switch (kind) {
    case "started":
      return `Started${on}`;
    case "left":
      return "Left the window";
    case "returned":
      return `Came back after ${duration(seconds)}`;
    case "leftFullScreen":
      return "Left full screen";
    case "paste":
      return entry.isBlocked
        ? `Tried to paste ${length} letters${at}`
        : `Pasted ${length} letters${at}`;
    case "offline":
      return `Had no internet for ${duration(seconds)}`;
    case "reopened":
      return `Opened the test again${on}`;
    case "otherDevice":
      return entry.device
        ? `Went on with another ${entry.device}`
        : "Went on with another device";
    case "waitsForTeacher":
      return "Wants to go on with another device";
    case "otherNetwork":
      return "Tried to open the test from another network";
    case "handedIn":
      return "Handed in";
    case "timeOver":
      return "Time over, handed in by itself";
    case "lateAnswers":
      return `${answers} ${answers === 1 ? "answer" : "answers"} arrived after the end`;
    case "countedLate":
      return `Late answers were counted${from}`;
    case "leftOutLate":
      return `Late answers were left out${from}`;
    case "moreTime":
      return `${minutes} more ${minutes === 1 ? "minute" : "minutes"}${from}`;
    case "letIn":
      return `Let back in${from}`;
    case "ended":
      return `Ended${from}`;
  }
}

export interface RecordLine {
  /** When it began. */
  at: Date;
  text: string;
}

/**
 * The record as it is read: leaving and coming back are one line, and a line
 * stands where it began. Staff and the student get the same words.
 */
export function readRecord(entries: readonly LogEntry[]): RecordLine[] {
  const lines = entries.flatMap((entry, index): RecordLine[] => {
    const { kind, seconds = 0 } = entry;
    const at = new Date(entry.at);
    const began = new Date(at.getTime() - seconds * 1000);
    if (kind === "returned")
      return [{ at: began, text: `Left the window for ${duration(seconds)}` }];
    if (kind === "offline")
      return [{ at: began, text: `No internet for ${duration(seconds)}` }];
    if (kind === "left") {
      const next = entries
        .slice(index + 1)
        .find((other) => other.kind === "returned" || other.kind === "left");
      return next?.kind === "returned" ? [] : [{ at, text: "Left the window" }];
    }
    return [{ at, text: describeEntry(entry) }];
  });
  return lines.sort((a, b) => a.at.getTime() - b.at.getTime());
}
