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
  | "moreTime"
  | "letIn"
  | "ended";

/** One line of what happened. Shown to staff and to the student. */
export interface LogEntry {
  at: string;
  kind: LogKind;
  /** Away or offline for so long. */
  seconds?: number;
  /** Letters pasted. */
  length?: number;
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
  const from = by ? ` by ${by}` : "";
  const at = question ? ` in question ${question}` : "";
  switch (kind) {
    case "started":
      return "Started";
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
      return "Opened the test again";
    case "otherDevice":
      return "Continued on another device";
    case "waitsForTeacher":
      return "Wants to continue on another device";
    case "otherNetwork":
      return "Tried to open the test from another network";
    case "handedIn":
      return "Handed in";
    case "timeOver":
      return "Time was over, handed in automatically";
    case "moreTime":
      return `${minutes} more ${minutes === 1 ? "minute" : "minutes"}${from}`;
    case "letIn":
      return `Let back in${from}`;
    case "ended":
      return `Ended${from}`;
  }
}
