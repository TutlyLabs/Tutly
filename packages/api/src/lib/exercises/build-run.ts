import { TRPCError } from "@trpc/server";

import type { Arguments } from "@tutly/utils/code-functions";
import type {
  CodeRun,
  Compare,
  Language,
  ProgramLanguage,
  SqlTable,
} from "@tutly/utils/code-run";
import {
  answerType,
  functionFiles,
  functionStarter,
  programStarter,
  readArguments,
  toStdin,
} from "@tutly/utils/code-functions";
import { LANGUAGES, limitsFor } from "@tutly/utils/code-run";

import type { Exercise } from "../../schemas/exercise";

/** A test as the runner needs it. Without `expected` it only runs. */
export interface TestToRun {
  id: string;
  input: string;
  expected?: string | SqlTable;
  isHidden: boolean;
}

const badRequest = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });

/** Decimal numbers differ in their last digits from language to language. */
const DECIMALS = 1e-6;

export function compareOf({ kind, signature, compare }: Exercise): Compare {
  if (kind !== "FUNCTION" || !signature) return compare;
  return answerType(signature).startsWith("double")
    ? { tolerance: DECIMALS, ...compare }
    : compare;
}

export const starterOf = (exercise: Exercise, language: Language): string => {
  const own = exercise.starters[language];
  if (own !== undefined) return own;
  if (language === "sql") return "";
  return exercise.kind === "FUNCTION" && exercise.signature
    ? functionStarter(language, exercise.signature)
    : programStarter(language);
};

function stdinOf({ kind, signature }: Exercise, input: string): string {
  if (kind !== "FUNCTION" || !signature) return input;
  const read: Arguments = readArguments(signature, input);
  if ("problem" in read) throw badRequest(`${read.param}: ${read.problem}`);
  return toStdin(read.values);
}

export function buildRun(
  exercise: Exercise,
  language: Language,
  code: string,
  tests: TestToRun[],
): CodeRun {
  if (!exercise.languages.includes(language))
    throw badRequest(
      `This exercise cannot be solved in ${LANGUAGES[language].name}.`,
    );
  const base = {
    limits: limitsFor(language, {
      seconds: exercise.seconds ?? undefined,
      memoryMb: exercise.memoryMb ?? undefined,
    }),
    compare: compareOf(exercise),
  };
  if (language === "sql") {
    return {
      ...base,
      language,
      files: { [LANGUAGES.sql.mainFile]: code },
      tests: tests.map(({ id, input, expected, isHidden }) => ({
        id,
        setup: input,
        ...(isHidden && { isHidden }),
        ...(exercise.readWith && { readWith: exercise.readWith }),
        ...(typeof expected === "object" && { expected }),
      })),
    };
  }
  return {
    ...base,
    language,
    files: filesOf(exercise, language, code),
    tests: tests.map(({ id, input, expected, isHidden }) => ({
      id,
      stdin: stdinOf(exercise, input),
      ...(isHidden && { isHidden }),
      ...(typeof expected === "string" && { expected }),
    })),
  };
}

const filesOf = (
  { kind, signature }: Exercise,
  language: ProgramLanguage,
  code: string,
) =>
  kind === "FUNCTION" && signature
    ? functionFiles(language, signature, code)
    : { [LANGUAGES[language].mainFile]: code };
