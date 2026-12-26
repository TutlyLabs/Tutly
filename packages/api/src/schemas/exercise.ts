import { z } from "zod";

import type { Signature, ValueType } from "@tutly/utils/code-functions";
import type { Language } from "@tutly/utils/code-run";
import { problemOf, VALUE_TYPES } from "@tutly/utils/code-functions";
import {
  LANGUAGE_IDS,
  MAX_MEMORY_MB,
  MAX_SECONDS,
} from "@tutly/utils/code-run";

import { assignmentIdSchema, classIdSchema, courseIdSchema } from "./common";

const KB = 1024;
export const EXERCISE_LIMITS = {
  tests: 100,
  /** Enough for a hundred thousand numbers. */
  testBytes: 1024 * KB,
  allTestsBytes: 6 * 1024 * KB,
  codeBytes: 64 * KB,
  topics: 8,
} as const;

const sizeOf = (text: string) => Buffer.byteLength(text);
const textUpTo = (bytes: number, message: string) =>
  z.string().refine((text) => sizeOf(text) <= bytes, message);

export const languageSchema = z.enum(LANGUAGE_IDS as [Language, ...Language[]]);

export const codeSchema = textUpTo(
  EXERCISE_LIMITS.codeBytes,
  "This is more code than one exercise can hold.",
);

const signatureSchema = z
  .object({
    name: z.string(),
    params: z
      .array(
        z.object({
          name: z.string(),
          type: z.enum(VALUE_TYPES as [ValueType, ...ValueType[]]),
        }),
      )
      .min(1)
      .max(8),
    returns: z.enum(VALUE_TYPES as [ValueType, ...ValueType[]]).nullable(),
  })
  .superRefine((signature: Signature, ctx) => {
    const message = problemOf(signature);
    if (message) ctx.addIssue({ code: "custom", message });
  });

export const compareSchema = z.object({
  by: z.enum(["lines", "words", "exact"]),
  tolerance: z.number().min(0).max(1).optional(),
  anyOrder: z.boolean().optional(),
});

export const difficultySchema = z.enum(["EASY", "MEDIUM", "HARD"]);

const exerciseShape = z.object({
  /** `FUNCTION`: only a function is written, our main file reads the input. */
  kind: z.enum(["PROGRAM", "FUNCTION", "SQL"]),
  languages: z.array(languageSchema).min(1),
  signature: signatureSchema.nullable().default(null),
  /** Only where the teacher wrote one, the others are made. */
  starters: z.partialRecord(languageSchema, codeSchema).default({}),
  solution: z
    .object({ language: languageSchema, code: codeSchema })
    .nullable()
    .default(null),
  compare: compareSchema.default({ by: "lines" }),
  /** For a fast language; slower ones get more. */
  seconds: z.number().min(0.5).max(MAX_SECONDS).nullable().default(null),
  memoryMb: z
    .number()
    .int()
    .min(32)
    .max(MAX_MEMORY_MB)
    .nullable()
    .default(null),
  /** SQL: read this after the student's statements, instead of their table. */
  readWith: codeSchema.nullable().default(null),
  topics: z
    .array(z.string().trim().min(1).max(40))
    .max(EXERCISE_LIMITS.topics)
    .default([]),
  difficulty: difficultySchema.nullable().default(null),
  /** Students find it in the practice list. */
  isPractice: z.boolean().default(false),
});

/** What `AssignmentConfig.exercise` holds. */
export const exerciseSchema = exerciseShape.superRefine((exercise, ctx) => {
  const say = (message: string) => ctx.addIssue({ code: "custom", message });
  const isSql = exercise.languages.includes("sql");
  if (isSql !== (exercise.kind === "SQL") || (isSql && exercise.languages[1]))
    say("SQL cannot be mixed with other languages.");
  if (exercise.kind === "FUNCTION" && !exercise.signature)
    say("Name the function that students write.");
});
export type Exercise = z.infer<typeof exerciseSchema>;

const tableSchema = z.object({
  columns: z.array(z.string()).max(100),
  rows: z.array(z.array(z.union([z.string(), z.number(), z.null()]))),
});

const LONG_TEST = "This test is too large.";

export const exerciseTestSchema = z.object({
  /** Of a test that exists already, so earlier results keep their test. */
  id: z.string().optional(),
  /** Standard input, one value per line for a function, or the tables. */
  input: textUpTo(EXERCISE_LIMITS.testBytes, LONG_TEST),
  expected: z.union([
    textUpTo(EXERCISE_LIMITS.testBytes, LONG_TEST),
    tableSchema,
  ]),
  isHidden: z.boolean(),
  points: z.number().int().min(0).max(100),
  /** Shown when a hidden test fails. */
  hint: z.string().trim().max(300).nullable().default(null),
});
export type ExerciseTest = z.infer<typeof exerciseTestSchema>;

/** What `AssignmentTestCase.metadata` holds. */
export const storedTestSchema = z.object({
  position: z.number().int(),
  input: z.string(),
  expected: z.union([z.string(), tableSchema]),
  hint: z.string().nullable(),
});

const testsSchema = z
  .array(exerciseTestSchema)
  .max(
    EXERCISE_LIMITS.tests,
    `An exercise can have up to ${EXERCISE_LIMITS.tests} tests.`,
  )
  .refine(
    (tests) => sizeOf(JSON.stringify(tests)) <= EXERCISE_LIMITS.allTestsBytes,
    "All tests together are too large.",
  );

const saveExerciseShape = z.object({
  id: assignmentIdSchema.optional(),
  courseId: courseIdSchema,
  classId: classIdSchema.nullable().default(null),
  title: z.string().trim().min(1, "Give the exercise a title.").max(150),
  details: z.string().max(100_000).default(""),
  detailsJson: z.any().optional(),
  dueDate: z.date().nullable().default(null),
  /** `null`: as often as they like. */
  maxAttempts: z.number().int().min(1).max(100).nullable().default(null),
  exercise: exerciseSchema,
  tests: testsSchema,
  /** No assignment: without marks, and only in the list to practise. */
  isOnlyPractice: z.boolean().default(false),
  /** A new one that began with an earlier one of the teacher. */
  copyOf: assignmentIdSchema.nullable().default(null),
});
export const saveExerciseSchema = saveExerciseShape.refine(
  ({ exercise, tests }) =>
    exercise.kind !== "SQL" || tests.some(({ isHidden }) => !isHidden),
  "Students need one test they can see. It shows them the tables.",
);
export type SaveExercise = z.infer<typeof saveExerciseSchema>;

export const tryExerciseSchema = z.object({
  courseId: courseIdSchema,
  exercise: exerciseSchema,
  tests: testsSchema,
  language: languageSchema,
  code: codeSchema,
  /** Leave the expected outputs out, to get them from the solution. */
  fillIn: z.boolean().default(false),
});

/** How it will look, before anything is stored. */
export const previewExerciseSchema = saveExerciseShape.pick({
  courseId: true,
  title: true,
  details: true,
  detailsJson: true,
  exercise: true,
  tests: true,
  maxAttempts: true,
});

export const ownExercisesSchema = z.object({
  search: z.string().trim().max(100).default(""),
});
