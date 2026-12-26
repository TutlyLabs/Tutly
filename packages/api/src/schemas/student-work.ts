import { z } from "zod";

import { submissionMode } from "@tutly/db/browser";

import { refSchema } from "./classroom";
import { personSchema } from "./home";

const testsSchema = z.object({
  passed: z.number().int(),
  total: z.number().int(),
});

export const workStatusSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("todo"), started: z.boolean() }),
  z.object({ kind: z.literal("waiting") }),
  z.object({
    kind: z.literal("marked"),
    score: z.number(),
    maxScore: z.number().nullable(),
  }),
]);

const workItemSchema = refSchema.extend({
  courseId: z.string(),
  classNumber: z.number().int().nullable(),
  status: workStatusSchema,
  addedAt: z.date(),
  dueDate: z.date().nullable(),
  /** The last time. */
  handedInAt: z.date().nullable(),
  markedAt: z.date().nullable(),
  /** The visible tests of the last run, for work that is still to do. */
  tests: testsSchema.nullable(),
});

export const ownWorkSchema = z.object({
  /** With assignments, the newest course first. */
  courses: z.array(
    refSchema.extend({
      handedIn: z.number().int(),
      work: z.number().int(),
    }),
  ),
  /**
   * To do comes first, in the order to do it. Then what waits for a mark and
   * what has one, the latest first.
   */
  items: z.array(workItemSchema),
  /** Out of 10. */
  average: z.number().nullable(),
});

const marksSchema = z.object({
  score: z.number(),
  maxScore: z.number().nullable(),
});

const attemptSchema = z.object({
  id: z.string(),
  handedInAt: z.date(),
  /** Where the work is, when it was handed in as a link. */
  link: z.string().nullable(),
  /** `null` while it waits for a mark. */
  marks: marksSchema
    .extend({
      at: z.date().nullable(),
      by: personSchema.nullable(),
      tests: marksSchema.nullable(),
      mentor: marksSchema.nullable(),
    })
    .nullable(),
  /** What the mentor wrote. */
  words: z.array(z.string()),
});

export const oneWorkSchema = refSchema.extend({
  details: z.string().nullable(),
  detailsJson: z.unknown(),
  link: z.string().nullable(),
  mode: z.enum(submissionMode),
  /** Whether there is a project to open in the playground. */
  hasProject: z.boolean(),
  addedAt: z.date(),
  dueDate: z.date().nullable(),
  course: refSchema,
  class: refSchema
    .extend({
      number: z.number().int().nullable(),
      heldAt: z.date(),
      hasRecording: z.boolean(),
    })
    .nullable(),
  mentor: personSchema.nullable(),
  hasStarted: z.boolean(),
  /** The work in progress, for its test runs. `null` once handed in. */
  draftId: z.string().nullable(),
  /** How often it can be handed in. */
  maxAttempts: z.number().int(),
  /** Handed in, the latest first. */
  attempts: z.array(attemptSchema),
  /** Names of the tests that students can see. */
  testNames: z.array(z.string()),
  /** The next one to do in this course. */
  next: workItemSchema.nullable(),
  /** Other work in this course that waits for a mark. */
  alsoWaiting: z
    .array(refSchema.extend({ handedInAt: z.date().nullable() }))
    .max(3),
});

export type OwnWork = z.infer<typeof ownWorkSchema>;
export type OneWork = z.infer<typeof oneWorkSchema>;
export type WorkItem = z.infer<typeof workItemSchema>;
