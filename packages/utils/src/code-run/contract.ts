import type { Language, ProgramLanguage } from "./languages";

/**
 * What the web app asks the runner to do, and what it gets back. Both sides and
 * the browser use these types.
 *
 * Code of a student only ever sees the input of the test that is running, in a
 * fresh process with an empty folder. `expected` stays outside its sandbox and
 * the comparison happens there too.
 */
export type CodeRun = ProgramRun | SqlRun;

interface RunBase {
  /** By name, without folders. One of them is the main file of the language. */
  files: Record<string, string>;
  limits: RunLimits;
  compare?: Compare;
}

export interface ProgramRun extends RunBase {
  language: ProgramLanguage;
  tests: ProgramTest[];
}

export interface SqlRun extends RunBase {
  language: "sql";
  tests: SqlTest[];
}

/** For each test. */
export interface RunLimits {
  /** Time on the processor, so a busy machine never fails a right solution. */
  timeMs: number;
  memoryMb: number;
  outputKb: number;
}

interface TestBase {
  id: string;
  /** Its result then says nothing but outcome, time and memory. */
  isHidden?: boolean;
}

export interface ProgramTest extends TestBase {
  stdin: string;
  /** Without it the outcome is `RAN` and the whole output comes back. */
  expected?: string;
}

export interface SqlTest extends TestBase {
  /** Creates the tables and fills them. */
  setup: string;
  /** Runs after the student's statements, its table is then the answer. */
  readWith?: string;
  expected?: SqlTable;
}

export interface SqlTable {
  columns: string[];
  rows: SqlValue[][];
}

export type SqlValue = string | number | null;

export interface Compare {
  /**
   * `lines`: spaces at the end of a line and empty lines at the end do not
   * count. `words`: only the words count. `exact`: everything counts.
   */
  by: "lines" | "words" | "exact";
  /** How far a number may be off, relative for numbers above 1. */
  tolerance?: number;
  /** The same lines, words or rows in another order are right too. */
  anyOrder?: boolean;
}

export type RunOutcome =
  | "PASSED"
  | "WRONG_OUTPUT"
  | "TOO_SLOW"
  | "TOO_MUCH_MEMORY"
  | "TOO_MUCH_OUTPUT"
  | "CRASHED"
  /** Ran to the end, and there was nothing to compare with. */
  | "RAN"
  /** Left out, because earlier tests were too slow. */
  | "NOT_RUN";

/** So one endless loop cannot hold up everyone else. */
export const MAX_SLOW_TESTS = 3;

/** More of an output than this is cut off when it was compared. */
export const SHOWN_OUTPUT_KB = 16;

export interface CodeResult {
  status: "DONE" | "DID_NOT_COMPILE" | "RUNNER_ERROR";
  /** Also there for warnings when it did compile. */
  compile?: { output: string; notes: CompilerNote[] };
  /** In the order of the tests. Empty when it did not compile. */
  results: TestResult[];
}

export interface CompilerNote {
  file: string;
  line: number;
  column?: number;
  message: string;
  isError: boolean;
}

export interface TestResult {
  id: string;
  outcome: RunOutcome;
  timeMs?: number;
  memoryKb?: number;

  /** The answer, without what was printed before it. */
  stdout?: string;
  /** Printed by the student while their function was running. */
  printed?: string;
  stderr?: string;
  isCut?: boolean;
  exitCode?: number;
  /** Where it crashed. */
  place?: { file: string; line: number };
  /** The table of an SQL answer. */
  table?: SqlTable;
  difference?: Difference;
}

/** Lines and columns start at 1. */
export interface TextPlace {
  line: number;
  column: number;
}

/** The first place where an answer is not what was expected. */
export interface Difference {
  answer: TextPlace;
  expected: TextPlace;
}

/** `GET /runs/:id`: a run that is not kept, for "Run". */
export type RunState =
  | { state: "WAITING"; ahead: number }
  | { state: "RUNNING" }
  | { state: "DONE"; result: CodeResult };

/** `GET /languages`: what is really installed. */
export interface InstalledLanguage {
  language: Language;
  version: string;
}
