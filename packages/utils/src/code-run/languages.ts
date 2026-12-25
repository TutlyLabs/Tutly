import type { RunLimits } from "./contract";

interface LanguageInfo {
  name: string;
  /** Compiled and started. */
  mainFile: string;
  /** The student's file when `mainFile` only calls their function. */
  functionFile: string;
  /** How much longer than C the same solution usually takes. */
  timeFactor: number;
  memoryMb: number;
}

/** A language is one entry here plus its image in the runner. */
export const LANGUAGES = {
  c: {
    name: "C",
    mainFile: "main.c",
    functionFile: "solution.c",
    timeFactor: 1,
    memoryMb: 128,
  },
  cpp: {
    name: "C++",
    mainFile: "main.cpp",
    functionFile: "solution.cpp",
    timeFactor: 1,
    memoryMb: 128,
  },
  java: {
    name: "Java",
    mainFile: "Main.java",
    functionFile: "Solution.java",
    timeFactor: 2,
    memoryMb: 256,
  },
  python: {
    name: "Python",
    mainFile: "main.py",
    functionFile: "solution.py",
    timeFactor: 4,
    memoryMb: 128,
  },
  javascript: {
    name: "JavaScript",
    mainFile: "main.js",
    functionFile: "solution.js",
    timeFactor: 2,
    memoryMb: 256,
  },
  go: {
    name: "Go",
    mainFile: "main.go",
    functionFile: "solution.go",
    timeFactor: 1,
    memoryMb: 128,
  },
  sql: {
    name: "SQL",
    mainFile: "query.sql",
    functionFile: "query.sql",
    timeFactor: 1,
    memoryMb: 128,
  },
} as const satisfies Record<string, LanguageInfo>;

export type Language = keyof typeof LANGUAGES;
export type ProgramLanguage = Exclude<Language, "sql">;

export const LANGUAGE_IDS = Object.keys(LANGUAGES) as Language[];

export const isLanguage = (value: unknown): value is Language =>
  typeof value === "string" && Object.hasOwn(LANGUAGES, value);

const DEFAULT_SECONDS = 2;
const OUTPUT_KB = 256;
export const MAX_SECONDS = 10;
export const MAX_MEMORY_MB = 512;

/**
 * `seconds` is what the teacher sets, meant for a fast language. Slower ones
 * get more by themselves.
 */
export function limitsFor(
  language: Language,
  chosen: { seconds?: number; memoryMb?: number } = {},
): RunLimits {
  const { timeFactor, memoryMb } = LANGUAGES[language];
  const seconds = Math.min(chosen.seconds ?? DEFAULT_SECONDS, MAX_SECONDS);
  return {
    timeMs: Math.round(seconds * timeFactor * 1000),
    memoryMb: Math.min(
      Math.max(chosen.memoryMb ?? memoryMb, memoryMb),
      MAX_MEMORY_MB,
    ),
    outputKb: OUTPUT_KB,
  };
}
