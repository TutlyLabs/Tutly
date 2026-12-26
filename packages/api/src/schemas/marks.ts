import { z } from "zod";

import { courseIdSchema, idSchema, usernameSchema } from "./common";
import { personSchema } from "./home";

const count = z.number().int();

export const MOST_COLUMNS = 40;
/** Halves and quarters are written down as they are. */
const scoreSchema = z.number().min(0).max(1000).multipleOf(0.25);

/** Something staff type marks for: a mid-term, a viva, a project. */
export const markColumnSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(1, "Give it a name").max(60),
  outOf: z.number().positive().max(1000).multipleOf(0.25),
  /** "2026-12-14", or nothing. */
  date: z.iso.date().nullable(),
  /** Each student sees the own mark. */
  isOpen: z.boolean(),
});
export const markColumnsSchema = z.array(markColumnSchema).max(MOST_COLUMNS);

export const saveColumnSchema = markColumnSchema
  .extend({ id: idSchema.optional() })
  .extend({ courseId: courseIdSchema });

export const columnRefSchema = z.object({
  courseId: courseIdSchema,
  columnId: idSchema,
});

export const setMarksSchema = columnRefSchema.extend({
  marks: z
    .array(
      z.object({
        username: usernameSchema,
        /** `null`: absent. Without it the mark is taken away. */
        score: scoreSchema.nullish(),
      }),
    )
    .min(1)
    .max(2000),
});

/** `null`: absent. */
const typedMarkSchema = z.object({ score: z.number().nullable() });

export const markBookSchema = z.object({
  /** May type, add columns and show marks to students. */
  canType: z.boolean(),
  columns: z.array(markColumnSchema),
  /** Whether the course has assignments, and classes with attendance. */
  hasWork: z.boolean(),
  hasAttendance: z.boolean(),
  /** In the order of the roll numbers. */
  students: z.array(
    z.object({
      person: personSchema,
      /** By the id of the column. A column without a mark is missing. */
      marks: z.record(z.string(), typedMarkSchema),
      /** For work in Tutly: the average out of 10, and what waits for a mark. */
      work: z.object({ average: z.number().nullable(), waiting: count }),
      /** In percent, `null` before the first class with a report. */
      attendance: count.nullable(),
    }),
  ),
});

export const ownMarksSchema = z.array(
  markColumnSchema.omit({ isOpen: true }).extend({
    /** `null`: absent. */
    score: z.number().nullable(),
    typedBy: personSchema.nullable(),
  }),
);

export type MarkColumn = z.infer<typeof markColumnSchema>;
export type SaveColumn = z.output<typeof saveColumnSchema>;
export type SetMarks = z.output<typeof setMarksSchema>;
export type MarkBook = z.infer<typeof markBookSchema>;
export type OwnMarks = z.infer<typeof ownMarksSchema>;
