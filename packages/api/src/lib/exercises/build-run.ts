import { TRPCError } from "@trpc/server";

import type { TestToRun } from "@tutly/utils/code-functions";
import type { CodeRun, Language } from "@tutly/utils/code-run";
import {
  functionStarter,
  InputProblem,
  programStarter,
  toCodeRun,
} from "@tutly/utils/code-functions";
import { LANGUAGES, limitsFor } from "@tutly/utils/code-run";

import type { Exercise } from "../../schemas/exercise";

const badRequest = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });

export const starterOf = (exercise: Exercise, language: Language): string => {
  const own = exercise.starters[language];
  if (own !== undefined) return own;
  if (language === "sql") return "";
  return exercise.kind === "FUNCTION" && exercise.signature
    ? functionStarter(language, exercise.signature)
    : programStarter(language);
};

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
  const limits = limitsFor(language, {
    seconds: exercise.seconds ?? undefined,
    memoryMb: exercise.memoryMb ?? undefined,
  });
  try {
    return toCodeRun(exercise, language, code, limits, tests);
  } catch (error) {
    if (error instanceof InputProblem) throw badRequest(error.message);
    throw error;
  }
}
