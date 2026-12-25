import type {
  CoursePerson,
  Join,
  MatchedReport,
  SettledName,
  Suggestion,
} from "@tutly/utils/attendance";
import {
  findClass,
  isSharedName,
  matchReport,
  mergeJoins,
  minutesOf,
} from "@tutly/utils/attendance";

import type { MeetingReport } from "./read-table";

export interface ReportFile {
  id: string;
  name: string;
  /** `null`: the file is something else. */
  report: MeetingReport | null;
}

export interface HeldClass {
  id: string;
  courseId: string;
  heldAt: Date;
  hasTime: boolean;
  /** Students with a record. */
  recorded: number;
}

/** What staff said about a file. `ADD` and `REPLACE` are for a second report. */
export type Choice =
  | { leftOut: true }
  | { classId: string; mode?: "ADD" | "REPLACE" };

export type FilePlace =
  | { is: "PLACED"; classId: string; mode?: "ADD" | "REPLACE" }
  | { is: "LEFT_OUT" }
  /** The class is known, but it has attendance already. */
  | { is: "SECOND"; classId: string }
  /** Several classes on that day, or none. */
  | { is: "OPEN"; options: string[] }
  | { is: "NO_REPORT" };

/** The class of a file: what staff chose, else by its date and time. */
export function placeFile(
  file: ReportFile,
  classes: readonly HeldClass[],
  choice: Choice | undefined,
): FilePlace {
  if (choice && "leftOut" in choice) return { is: "LEFT_OUT" };
  if (!file.report) return { is: "NO_REPORT" };
  const found = file.report.start
    ? findClass(file.report.start, classes)
    : { classId: null, options: [] };
  const classId = choice?.classId ?? found.classId;
  if (!classId) return { is: "OPEN", options: found.options };
  const cls = classes.find(({ id }) => id === classId);
  if (cls && cls.recorded > 0 && !choice?.mode)
    return { is: "SECOND", classId };
  return { is: "PLACED", classId, mode: choice?.mode };
}

export interface CourseContext {
  people: (CoursePerson & { id?: string; image?: string | null })[];
  settled: SettledName[];
}

export interface ClassReport extends MatchedReport {
  classId: string;
  courseId: string;
  mode?: "ADD" | "REPLACE";
}

export interface ClassLines {
  classId: string;
  courseId: string;
  mode?: "ADD" | "REPLACE";
  lines: MeetingReport["lines"];
}

/** The lines of each class together, also when a meeting was started twice. */
export function linesPerClass(
  files: readonly { file: ReportFile; place: FilePlace }[],
  classes: readonly HeldClass[],
): ClassLines[] {
  const found = new Map<string, ClassLines>();
  for (const { file, place } of files) {
    if (place.is !== "PLACED" || !file.report) continue;
    const { classId, mode } = place;
    const courseId = classes.find(({ id }) => id === classId)?.courseId;
    if (!courseId) continue;
    const known = found.get(classId);
    found.set(classId, {
      classId,
      courseId,
      mode: mode ?? known?.mode,
      lines: [...(known?.lines ?? []), ...file.report.lines],
    });
  }
  return [...found.values()];
}

export const matchClass = (
  { lines, ...cls }: ClassLines,
  { people, settled }: CourseContext,
): ClassReport => ({ ...matchReport(lines, people, settled), ...cls });

export const nameKey = (name: string) =>
  name.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * What one answer is about: the name in every report, but only this class for
 * "iPhone", which may be somebody else the next day.
 */
export const answerKey = (name: string, classId: string) =>
  isSharedName(name) ? `${classId} ${nameKey(name)}` : nameKey(name);

/** The answers of staff: who a name is, or `null` to leave it out. */
export type Answers = ReadonlyMap<string, string | null>;

/** Matching takes a moment, so an answer only moves its name. */
export function withAnswers(
  report: ClassReport,
  answers: Answers,
): ClassReport {
  const answerTo = (name: string) =>
    answers.get(answerKey(name, report.classId));
  if (report.open.every(({ name }) => answerTo(name) === undefined))
    return report;
  const placed = new Map(
    report.placed.map((person) => [person.username, person]),
  );
  for (const { name, joins } of report.open) {
    const username = answerTo(name);
    if (!username) continue;
    const known = placed.get(username);
    const all = mergeJoins(known?.joins ?? [], joins);
    placed.set(username, {
      username,
      by: known?.by ?? "STAFF",
      minutes: minutesOf(all),
      joins: all,
    });
  }
  return {
    ...report,
    placed: [...placed.values()],
    open: report.open.filter(({ name }) => answerTo(name) === undefined),
  };
}

export interface UnknownName {
  /** For the answer. */
  key: string;
  name: string;
  classIds: string[];
  courseIds: string[];
  shortest: number;
  longest: number;
  suggestion: Suggestion | null;
}

/** Every open name once, the ones in most reports first. */
export function unknownNames(reports: readonly ClassReport[]): UnknownName[] {
  const names = new Map<string, UnknownName>();
  for (const { open, courseId, classId } of reports) {
    for (const { name, minutes, suggestion } of open) {
      const id = answerKey(name, classId);
      const known = names.get(id);
      names.set(id, {
        key: id,
        name: known?.name ?? name,
        classIds: [...(known?.classIds ?? []), classId],
        courseIds: [...new Set([...(known?.courseIds ?? []), courseId])],
        shortest: Math.min(known?.shortest ?? minutes, minutes),
        longest: Math.max(known?.longest ?? minutes, minutes),
        suggestion: known?.suggestion ?? suggestion,
      });
    }
  }
  return [...names.values()].sort(
    (a, b) =>
      b.classIds.length - a.classIds.length ||
      Number(isSharedName(a.name)) - Number(isSharedName(b.name)) ||
      b.longest - a.longest,
  );
}

export interface Stays {
  /** Minutes that one bar stands for. */
  step: number;
  /** People per bar, the first one from 0 minutes. */
  bars: number[];
}

const MOST_BARS = 13;

/** How long people stayed. A few very long stays share the last bar. */
export function staysOf(reports: readonly ClassReport[]): Stays {
  const minutes = reports
    .flatMap(({ placed }) => placed.map((person) => person.minutes))
    .sort((a, b) => a - b);
  const usual = minutes[Math.floor(minutes.length * 0.98)] ?? 0;
  const step = [5, 10, 15, 20, 30].find((n) => usual < n * MOST_BARS) ?? 60;
  const bars = Array.from<number>({ length: MOST_BARS }).fill(0);
  for (const stay of minutes) {
    bars[Math.min(Math.floor(stay / step), MOST_BARS - 1)]! += 1;
  }
  return { step, bars };
}

export interface ClassTotals {
  classId: string;
  present: number;
  early: number;
}

export const totalsOf = (
  reports: readonly ClassReport[],
  presentFrom: number,
): ClassTotals[] =>
  reports.map(({ classId, placed }) => {
    const present = placed.filter(
      ({ minutes }) => minutes >= presentFrom,
    ).length;
    return { classId, present, early: placed.length - present };
  });

/** What the server gets for one class. No email address is in here. */
export const toSave = (
  report: ClassReport,
  presentFrom: number,
  answers: Answers,
) => ({
  classId: report.classId,
  presentFrom,
  ifUploaded: report.mode,
  people: report.placed.map(({ username, joins }) => ({ username, joins })),
  open: report.open.map(({ name, joins }) => ({ name, joins })),
  settled: report.placed.flatMap(({ username, joins }) =>
    [...new Map(joins.map(({ name }) => [nameKey(name), name]))]
      .filter(
        ([key, name]) => !isSharedName(name) && answers.get(key) === username,
      )
      .map(([, name]) => ({ name, username })),
  ),
});
