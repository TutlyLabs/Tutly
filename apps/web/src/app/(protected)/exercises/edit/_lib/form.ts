import type { TextNode } from "@/components/exercise/RichText";
import type { RouterInputs, RouterOutputs } from "@/trpc/react";
import {
  answerType,
  problemOf,
  readArguments,
  readValue,
  type Signature,
  writeValue,
} from "@tutly/utils/code-functions";
import {
  type Compare,
  judge,
  judgeTable,
  type Language,
  LANGUAGE_IDS,
  type SqlTable,
  type TestResult,
} from "@tutly/utils/code-run";

import { plainText } from "./find-examples";
import { readSignature } from "./read-signature";

export type Kind = "PROGRAM" | "FUNCTION" | "SQL";
export type Difficulty = "EASY" | "MEDIUM" | "HARD";
export const PROGRAM_LANGUAGES = LANGUAGE_IDS.filter((id) => id !== "sql");

export const LEVELS: { value: Difficulty | "NONE"; label: string }[] = [
  { value: "NONE", label: "Not said" },
  { value: "EASY", label: "Easy" },
  { value: "MEDIUM", label: "Medium" },
  { value: "HARD", label: "Hard" },
];

/** Practice stands in a list of its own, without a date and without marks. */
export type Use = "ASSIGNMENT" | "BOTH" | "PRACTICE";

export interface TestRow {
  /** Only on this page. */
  key: string;
  /** Once it is stored. */
  id?: string;
  input: string;
  expected: string | SqlTable;
  /** Written by hand, so the solution has to agree instead of filling it in. */
  isTyped: boolean;
  isHidden: boolean;
  points: number;
  hint: string;
}

export interface Form {
  title: string;
  text: TextNode | null;
  kind: Kind;
  /** The teacher chose it, so the solution does not any more. */
  isKindChosen: boolean;
  signature: Signature | null;
  /** Empty: all of them. */
  languages: Language[];
  language: Language;
  solution: string;
  starters: Partial<Record<Language, string>>;
  by: Compare["by"];
  tolerance: number;
  /** `null`: for SQL as the solution says, otherwise it matters. */
  anyOrder: boolean | null;
  readWith: string;
  seconds: number;
  difficulty: Difficulty | null;
  topics: string;
  use: Use;
  /** The earlier one that this began with. */
  copyOf: string | null;
  maxAttempts: number | null;
  /** "2026-12-31" in India, or empty. */
  dueDay: string;
  courseId: string;
  classId: string | null;
  tests: TestRow[];
}

let lastKey = 0;
export const newTest = (changes: Partial<TestRow> = {}): TestRow => ({
  key: `t${++lastKey}-${Date.now().toString(36)}`,
  input: "",
  expected: "",
  isTyped: false,
  isHidden: true,
  points: 10,
  hint: "",
  ...changes,
});

export const DEFAULT_SECONDS = 2;

export const emptyForm = (courseId: string, classId: string | null): Form => ({
  title: "",
  text: null,
  kind: "PROGRAM",
  isKindChosen: false,
  signature: null,
  languages: [],
  language: "python",
  solution: "",
  starters: {},
  by: "lines",
  tolerance: 0,
  anyOrder: null,
  readWith: "",
  seconds: DEFAULT_SECONDS,
  difficulty: null,
  topics: "",
  use: "ASSIGNMENT",
  copyOf: null,
  maxAttempts: null,
  dueDay: "",
  courseId,
  classId,
  tests: [],
});

const READS_INPUT =
  /\binput\s*\(|\bstdin\b|\bScanner\b|\bBufferedReader\b|\bcin\b|\bscanf\b|\bgetchar\b|\breadFileSync\b|\bmain\s*\(/;

/** What students write follows from what the teacher wrote. */
export function withSolution(form: Form, solution: string): Form {
  const next = { ...form, solution };
  if (form.kind === "SQL") return next;
  const found = READS_INPUT.test(solution)
    ? null
    : readSignature(form.language, solution);
  if (form.isKindChosen)
    return form.kind === "FUNCTION" && found
      ? { ...next, signature: found }
      : next;
  return found
    ? { ...next, kind: "FUNCTION", signature: found }
    : { ...next, kind: "PROGRAM" };
}

export function withKind(form: Form, kind: Kind): Form {
  const next = { ...form, kind, isKindChosen: true };
  if (kind === "SQL") return { ...next, language: "sql", languages: [] };
  return {
    ...next,
    language: form.language === "sql" ? "python" : form.language,
    signature:
      kind === "FUNCTION"
        ? (form.signature ??
          readSignature(form.language, form.solution) ?? {
            name: "solve",
            params: [{ name: "nums", type: "int[]" }],
            returns: "int",
          })
        : form.signature,
  };
}

export const languagesOf = ({ kind, languages }: Form): Language[] =>
  kind === "SQL"
    ? ["sql"]
    : languages.length > 0
      ? languages
      : PROGRAM_LANGUAGES;

/** Without an order in the solution, the order of the rows means nothing. */
export const ignoresOrder = ({ anyOrder, kind, solution }: Form) =>
  anyOrder ?? (kind === "SQL" && !/\border\s+by\b/i.test(solution));

export const compareOf = (form: Form): Compare => ({
  by: form.by,
  ...(form.tolerance > 0 && { tolerance: form.tolerance }),
  ...(ignoresOrder(form) && { anyOrder: true }),
});

type Exercise = RouterInputs["exercises"]["save"]["exercise"];

export function toExercise(form: Form): Exercise {
  const languages = languagesOf(form);
  return {
    kind: form.kind,
    languages,
    signature: form.kind === "FUNCTION" ? form.signature : null,
    starters: Object.fromEntries(
      languages.flatMap((language) => {
        const starter = form.starters[language];
        return starter === undefined ? [] : [[language, starter]];
      }),
    ),
    solution: form.solution.trim()
      ? { language: form.language, code: form.solution }
      : null,
    compare: compareOf(form),
    seconds: form.seconds === DEFAULT_SECONDS ? null : form.seconds,
    readWith:
      form.kind === "SQL" && form.readWith.trim() ? form.readWith : null,
    topics: form.topics
      .split(",")
      .map((topic) => topic.trim())
      .filter(Boolean)
      .slice(0, 8),
    difficulty: form.difficulty,
    isPractice: form.use !== "ASSIGNMENT",
  };
}

/** Where it goes, and until when. Practice has neither class nor date. */
export function placeOf({ use, classId, dueDay, maxAttempts }: Form) {
  const isOnlyPractice = use === "PRACTICE";
  return {
    isOnlyPractice,
    classId: isOnlyPractice ? null : classId,
    dueDate: !isOnlyPractice && dueDay ? new Date(dueDay) : null,
    maxAttempts: isOnlyPractice ? null : maxAttempts,
  };
}

/** One value on each line, as it is stored. A problem in words, otherwise. */
export function readInput(
  form: Pick<Form, "kind" | "signature">,
  input: string,
): { input: string } | { problem: string } {
  if (form.kind !== "FUNCTION" || !form.signature) return { input };
  const read = readArguments(form.signature, input);
  return "problem" in read
    ? { problem: `${read.param}: ${read.problem}` }
    : { input: read.values.map(writeValue).join("\n") };
}

export function readExpected(
  form: Pick<Form, "kind" | "signature">,
  expected: TestRow["expected"],
): TestRow["expected"] | null {
  if (form.kind !== "FUNCTION" || !form.signature) return expected;
  if (typeof expected !== "string") return null;
  const read = readValue(expected, answerType(form.signature));
  return "value" in read ? writeValue(read.value) : null;
}

/** What the solution said about one input. */
export interface Answer {
  /** Of the solution and its settings, so an old answer is not taken for new. */
  stamp: string;
  input: string;
  result: TestResult;
}

export const stampOf = (form: Form) =>
  JSON.stringify([
    form.kind,
    form.language,
    form.solution,
    form.kind === "FUNCTION" && form.signature,
    form.readWith,
    form.seconds,
  ]);

export const outputOf = ({ result }: Answer): TestRow["expected"] =>
  result.table ?? (result.stdout ?? "").replace(/\s+$/, "");

export type RowState =
  | { kind: "empty" }
  /** The solution has not answered this input yet. */
  | { kind: "open" }
  | { kind: "ready"; output: TestRow["expected"] }
  | { kind: "problem"; words: string; answer?: TestRow["expected"] };

const FAILED: Partial<Record<TestResult["outcome"], string>> = {
  TOO_SLOW: "Your solution is too slow for this input.",
  TOO_MUCH_MEMORY: "Your solution needs too much memory for this input.",
  TOO_MUCH_OUTPUT: "Your solution prints too much for this input.",
  CRASHED: "Your solution crashes on this input.",
  NOT_RUN: "Your solution was too slow before, so this one did not run.",
};

export function rowState(
  form: Form,
  row: TestRow,
  answer: Answer | undefined,
  /** Stored like this, with this solution: nothing has to run again. */
  isStored: boolean,
): RowState {
  // Nothing on standard input can be meant.
  if (!row.input.trim() && !row.isTyped && !answer) return { kind: "empty" };
  const input = readInput(form, row.input);
  if ("problem" in input) return { kind: "problem", words: input.problem };
  if (row.isTyped && readExpected(form, row.expected) === null)
    return {
      kind: "problem",
      words: "This cannot be what the function gives back.",
    };
  if (isStored) return { kind: "ready", output: row.expected };

  const isCurrent =
    answer?.stamp === stampOf(form) && answer.input === input.input;
  if (!form.solution.trim() || !isCurrent)
    return row.isTyped && !form.solution.trim()
      ? { kind: "ready", output: row.expected }
      : { kind: "open" };
  const failed = FAILED[answer.result.outcome];
  if (failed) return { kind: "problem", words: failed };
  const output = outputOf(answer);
  if (!row.isTyped) return { kind: "ready", output };
  const expected = readExpected(form, row.expected)!;
  const isRight =
    typeof expected === "string"
      ? typeof output === "string" &&
        judge(output, expected, compareOf(form)).isRight
      : typeof output === "object" &&
        judgeTable(output, expected, compareOf(form));
  return isRight
    ? { kind: "ready", output: row.expected }
    : {
        kind: "problem",
        words: `Your solution gives ${typeof output === "string" ? short(output) : "another table"}.`,
        answer: output,
      };
}

const short = (text: string) => {
  const line = text.replace(/\s+/g, " ").trim();
  return !line ? "nothing" : line.length > 40 ? `${line.slice(0, 40)}…` : line;
};

const NEEDS_TABLES =
  "Students need one test they can see. It shows them the tables.";

/** Why it cannot be published yet. `null`: it can. */
export function whatIsMissing(
  form: Form,
  states: RowState[],
  hasProblem: boolean,
): string | null {
  if (!plainText(form.text)) return "Text and solution come first.";
  if (!form.solution.trim() && !form.tests.some(({ isTyped }) => isTyped))
    return "Text and solution come first.";
  if (!form.title.trim()) return "It needs a name.";
  if (form.kind === "FUNCTION" && form.signature) {
    const problem = problemOf(form.signature);
    if (problem) return problem;
  }
  if (hasProblem) return "Your solution does not start yet.";
  const wanted = states.filter(({ kind }) => kind !== "empty");
  if (wanted.length === 0) return "Add a test first.";
  if (
    form.kind === "SQL" &&
    form.tests.every((test, i) => test.isHidden || states[i]?.kind === "empty")
  )
    return NEEDS_TABLES;
  const bad = states.findIndex(({ kind }) => kind === "problem");
  if (bad >= 0) return `Look at test ${bad + 1} first.`;
  if (states.some(({ kind }) => kind === "open"))
    return "Your solution is still running.";
  return null;
}

/** Only rows with something in them, with the output that counts. */
export const toTests = (form: Form, states: RowState[]) =>
  form.tests.flatMap((row, index) => {
    const state = states[index]!;
    if (state.kind !== "ready") return [];
    const input = readInput(form, row.input);
    return [
      {
        ...(row.id && { id: row.id }),
        input: "input" in input ? input.input : row.input,
        expected: readExpected(form, state.output) ?? state.output,
        isHidden: row.isHidden,
        points: row.points,
        hint: row.hint.trim() || null,
      },
    ];
  });

type Stored = RouterOutputs["exercises"]["forEditing"];

const INDIA = 5.5 * 60 * 60 * 1000;
const dayInIndia = (date: Date) =>
  new Date(date.getTime() + INDIA).toISOString().slice(0, 10);

const asText = (details: string | null): TextNode | null =>
  details?.trim()
    ? {
        type: "doc",
        content: details.split("\n").map((line) => ({
          type: "paragraph",
          ...(line && { content: [{ type: "text", text: line }] }),
        })),
      }
    : null;

export function fromStored(stored: Stored): Form {
  const { exercise, tests } = stored;
  const { solution, compare, languages } = exercise;
  const isAll =
    languages.length === PROGRAM_LANGUAGES.length || exercise.kind === "SQL";
  return {
    ...emptyForm(stored.courseId ?? "", stored.classId),
    title: stored.title,
    text: (stored.detailsJson as TextNode | null) ?? asText(stored.details),
    kind: exercise.kind,
    isKindChosen: true,
    signature: exercise.signature,
    languages: isAll ? [] : languages,
    language: solution?.language ?? languages[0] ?? "python",
    solution: solution?.code ?? "",
    starters: exercise.starters,
    by: compare.by,
    tolerance: compare.tolerance ?? 0,
    anyOrder: compare.anyOrder ?? false,
    readWith: exercise.readWith ?? "",
    seconds: exercise.seconds ?? DEFAULT_SECONDS,
    difficulty: exercise.difficulty,
    topics: exercise.topics.join(", "),
    use: stored.isOnlyPractice
      ? "PRACTICE"
      : exercise.isPractice
        ? "BOTH"
        : "ASSIGNMENT",
    maxAttempts: stored.maxAttempts,
    dueDay: stored.dueDate ? dayInIndia(stored.dueDate) : "",
    tests: tests.map(({ hint, ...test }) =>
      newTest({ ...test, hint: hint ?? "", isTyped: !solution }),
    ),
  };
}
