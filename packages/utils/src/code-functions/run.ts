import type {
  CodeRun,
  Compare,
  RunLimits,
  SqlTable,
} from "../code-run/contract";
import type { Language } from "../code-run/languages";
import type { Signature } from "./values";
import { LANGUAGES } from "../code-run/languages";
import { functionFiles } from "./files";
import { answerType, readArguments, toStdin } from "./values";

/** What decides how the code for an exercise is run. */
export interface ExerciseRules {
  kind: "PROGRAM" | "FUNCTION" | "SQL";
  signature: Signature | null;
  compare: Compare;
  readWith: string | null;
}

/** A test as the runner needs it. Without `expected` it only runs. */
export interface TestToRun {
  id: string;
  input: string;
  expected?: string | SqlTable;
  isHidden?: boolean;
}

/** An input that does not fit the function, in words for whoever typed it. */
export class InputProblem extends Error {
  constructor(
    readonly param: string,
    readonly problem: string,
  ) {
    super(`${param}: ${problem}`);
  }
}

/** Decimal numbers differ in their last digits from language to language. */
const DECIMALS = 1e-6;

function compareOf({ kind, signature, compare }: ExerciseRules): Compare {
  if (kind !== "FUNCTION" || !signature) return compare;
  return answerType(signature).startsWith("double")
    ? { tolerance: DECIMALS, ...compare }
    : compare;
}

function stdinOf({ kind, signature }: ExerciseRules, input: string): string {
  if (kind !== "FUNCTION" || !signature) return input;
  const read = readArguments(signature, input);
  if ("problem" in read) throw new InputProblem(read.param, read.problem);
  return toStdin(read.values);
}

/** The server and the browser build a run alike, so both give one answer. */
export function toCodeRun(
  rules: ExerciseRules,
  language: Language,
  code: string,
  limits: RunLimits,
  tests: TestToRun[],
): CodeRun {
  const { mainFile } = LANGUAGES[language];
  const base = { limits, compare: compareOf(rules) };
  if (language === "sql") {
    return {
      ...base,
      language,
      files: { [mainFile]: code },
      tests: tests.map(({ id, input, expected, isHidden }) => ({
        id,
        setup: input,
        ...(isHidden && { isHidden }),
        ...(rules.readWith && { readWith: rules.readWith }),
        ...(typeof expected === "object" && { expected }),
      })),
    };
  }
  return {
    ...base,
    language,
    files:
      rules.kind === "FUNCTION" && rules.signature
        ? functionFiles(language, rules.signature, code)
        : { [mainFile]: code },
    tests: tests.map(({ id, input, expected, isHidden }) => ({
      id,
      stdin: stdinOf(rules, input),
      ...(isHidden && { isHidden }),
      ...(typeof expected === "string" && { expected }),
    })),
  };
}
