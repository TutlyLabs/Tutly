import { capital, dayName, timeOfDay } from "@/lib/when";
import type { RouterOutputs } from "@/trpc/react";
import type { RunOutcome } from "@tutly/utils/code-run";

export type Results = RouterOutputs["exercises"]["howItWent"];
export type Student = Results["students"][number];
export type Failing = Results["failing"][number];

export const resultsHref = (
  id: string,
  more: { student?: string; similar?: "1" } = {},
) => `/exercises/results?${new URLSearchParams({ id, ...more })}`;

export const GROUPS = {
  HANDED_IN: "Handed in",
  ALL_PASS: "All tests pass",
  NOT_YET: "Not all pass",
  NOT_STARTED: "Not handed in",
} as const;
export type Group = keyof typeof GROUPS;

const passesAll = ({ passed, total }: Student) =>
  total !== null && passed === total;

export const isIn: Record<Group, (student: Student) => boolean> = {
  HANDED_IN: ({ handIns }) => handIns > 0,
  ALL_PASS: passesAll,
  NOT_YET: (student) => student.handIns > 0 && !passesAll(student),
  NOT_STARTED: ({ handIns }) => handIns === 0,
};

export const finds = (text: string) => {
  const wanted = text.trim().toLowerCase();
  return ({ name, username }: { name: string; username: string }) =>
    `${name} ${username}`.toLowerCase().includes(wanted);
};

/** "Today, 4:12 pm" while it is near, later only the day. */
export function whenWords(date: Date, now = new Date()) {
  const day = dayName(date, now);
  return capital(day === "today" ? `today, ${timeOfDay(date)}` : day);
}

export function averages(students: Student[]) {
  const done = students.filter(({ score }) => score !== null);
  const handedIn = students.filter(isIn.HANDED_IN);
  const mean = (values: number[]) =>
    values.reduce((sum, value) => sum + value, 0) / values.length;
  return {
    /** `null` before the first result. */
    points: done[0] ? Math.round(mean(done.map((s) => s.score ?? 0))) : null,
    handIns: handedIn[0]
      ? Math.round(mean(handedIn.map((s) => s.handIns)) * 10) / 10
      : null,
  };
}

/** Beside the input of a test that many fail. */
export const FAILS: Record<RunOutcome, string> = {
  PASSED: "",
  RAN: "",
  NOT_RUN: "Did not run",
  WRONG_OUTPUT: "Wrong output",
  CRASHED: "Crashes",
  TOO_SLOW: "Too slow",
  TOO_MUCH_MEMORY: "Too much memory",
  TOO_MUCH_OUTPUT: "Prints too much",
};

const THERE: Partial<Record<RunOutcome, string>> = {
  WRONG_OUTPUT: "most programs give another answer",
  CRASHED: "most programs crash",
  TOO_SLOW: "most programs are too slow",
  TOO_MUCH_MEMORY: "most programs need too much memory",
  TOO_MUCH_OUTPUT: "most programs print too much",
};

/** To change before it is sent. The input of a hidden test is not in it. */
export function explainText(
  title: string,
  { number, outcome, isHidden, input, hint }: Failing,
  link: string,
) {
  return [
    `Many of you are stuck at test ${number} of “${title}”: ${(outcome && THERE[outcome]) ?? "it fails"} there.`,
    ...(isHidden ? [] : input ? [`The input is: ${input}`] : []),
    ...(hint ? [`A hint: ${hint}`] : []),
    link,
  ].join("\n\n");
}

export function missingText(
  title: string,
  dueDate: Date | null,
  link: string,
  now = new Date(),
) {
  const isOpen = dueDate && dueDate > now;
  return [
    isOpen
      ? `“${title}” is still open. It is due ${dayName(dueDate, now)}, ${timeOfDay(dueDate)}.`
      : `I have nothing from you yet for “${title}”.`,
    "Is something in the way? Write to me.",
    link,
  ].join("\n\n");
}

export const marksRows = (
  students: Student[],
  points: number,
  tests: number,
) => [
  [
    "Roll number",
    "Name",
    "Points",
    "Out of",
    "Tests passed",
    "Tests",
    "Hand-ins",
    "Last hand-in",
  ],
  ...students.map((student) => [
    student.username,
    student.name,
    student.score,
    student.maxScore ?? points,
    student.passed,
    student.total ?? tests,
    student.handIns,
    student.lastAt && whenInSheet(student.lastAt),
  ]),
];

/** A form every sheet reads as a date. */
const whenInSheet = (date: Date) =>
  new Date(date.getTime() + 5.5 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 16)
    .replace("T", " ");

/** "Ananya, Kabir and 3 more" */
export function namesOf(students: { name: string }[], shown = 2) {
  const names = students.map(({ name }) => name);
  if (names.length <= shown + 1)
    return [names.slice(0, -1).join(", "), names.at(-1)]
      .filter(Boolean)
      .join(" and ");
  return `${names.slice(0, shown).join(", ")} and ${names.length - shown} more`;
}
