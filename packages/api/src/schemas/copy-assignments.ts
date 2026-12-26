import { z } from "zod";

import { submissionMode } from "@tutly/db/browser";

import { refSchema } from "./classroom";
import { assignmentIdSchema, classIdSchema, courseIdSchema } from "./common";

const MAX_COURSES = 5;
const MAX_ASSIGNMENTS = 100;

const isUnique = (ids: readonly string[]) => new Set(ids).size === ids.length;

const targetIdsSchema = z
  .array(courseIdSchema)
  .min(1)
  .max(MAX_COURSES)
  .refine(isUnique, "Each course can be chosen once");

export const copySourcesInputSchema = z.object({
  intoCourseIds: targetIdsSchema,
});

export const copyOptionsInputSchema = copySourcesInputSchema
  .extend({ fromCourseId: courseIdSchema })
  .refine(
    ({ fromCourseId, intoCourseIds }) => !intoCourseIds.includes(fromCourseId),
    "Choose another course to copy into",
  );

export const copyAssignmentsSchema = z
  .object({
    fromCourseId: courseIdSchema,
    into: z
      .array(
        z.object({
          courseId: courseIdSchema,
          assignments: z
            .array(
              z.object({
                id: assignmentIdSchema,
                /** `null`: in the course, without a class. */
                classId: classIdSchema.nullable(),
              }),
            )
            .min(1)
            .max(MAX_ASSIGNMENTS)
            .refine(
              (chosen) => isUnique(chosen.map(({ id }) => id)),
              "Each assignment can be copied once",
            ),
        }),
      )
      .min(1)
      .max(MAX_COURSES)
      .refine(
        (into) => isUnique(into.map(({ courseId }) => courseId)),
        "Each course can be chosen once",
      ),
    /** One for each intended copy. Sending it again copies nothing twice. */
    idempotencyKey: z.string().min(16).max(100),
  })
  .refine(
    ({ fromCourseId, into }) =>
      into.every(({ courseId }) => courseId !== fromCourseId),
    "Choose another course to copy into",
  );

export const copySourcesSchema = z.array(
  refSchema.extend({ assignments: z.number().int() }),
);

/** The same number as on every other page. A class can have none. */
const numberedClassSchema = refSchema.extend({
  number: z.number().int().nullable(),
});

export const copyOptionsSchema = z.object({
  from: refSchema,
  into: z.array(refSchema.extend({ classes: z.array(numberedClassSchema) })),
  /** Newest class first, those without a class last. */
  assignments: z.array(
    refSchema.extend({
      submissionMode: z.enum(submissionMode),
      dueDate: z.date().nullable(),
      class: numberedClassSchema.nullable(),
      /** Only the tests that students can see. */
      tests: z.number().int(),
      hasStarterCode: z.boolean(),
      into: z.array(
        z.object({
          courseId: z.string(),
          /** The class with the same number, if there is one. */
          suggestedClassId: z.string().nullable(),
          alreadyThere: z
            .object({
              id: z.string(),
              class: numberedClassSchema.nullable(),
            })
            .nullable(),
        }),
      ),
    }),
  ),
});

export const copiedAssignmentsSchema = z.object({
  copies: z.array(
    refSchema.extend({
      sourceId: z.string(),
      courseId: z.string(),
      classId: z.string().nullable(),
      dueDate: z.date().nullable(),
    }),
  ),
});

export type CopyAssignments = z.infer<typeof copyAssignmentsSchema>;
export type CopySources = z.infer<typeof copySourcesSchema>;
export type CopyOptions = z.infer<typeof copyOptionsSchema>;
export type CopiedAssignment = z.infer<
  typeof copiedAssignmentsSchema
>["copies"][number];
