import { z } from "zod";

import { submissionMode } from "@tutly/db/browser";

import { refSchema } from "./classroom";
import { idSchema, paginationSchema } from "./common";
import { personSchema } from "./home";

/** The marks of a person go from 0 to this. */
export const MOST_POINTS = 10;

export const markingTabSchema = z.enum(["toMark", "marked", "older"]);

export const markingListInputSchema = paginationSchema.extend({
  tab: markingTabSchema,
  courseId: z.string().optional(),
  assignmentId: z.string().optional(),
  search: z.string().trim().max(100).optional(),
});

const testsSchema = z.object({
  passed: z.number().int(),
  total: z.number().int(),
});
const totalSchema = z.object({
  score: z.number(),
  maxScore: z.number().nullable(),
});

const workRefSchema = refSchema.extend({
  courseId: z.string(),
  courseTitle: z.string(),
  classNumber: z.number().int().nullable(),
});

export const markingOverviewSchema = z.object({
  courses: z.array(refSchema),
  toMark: z.number().int(),
  marked: z.number().int(),
  /** Without a mark for so long that nobody has to do it any more. */
  older: z.number().int(),
  /** Assignments with something to mark, the newest hand-in first. */
  piles: z.array(
    workRefSchema.extend({
      toMark: z.number().int(),
      marked: z.number().int(),
      handedIn: z.number().int(),
    }),
  ),
  own: z.object({
    /** Marked by the viewer in the last 30 days. */
    recently: z.number().int(),
    /** Out of 10, of the same marks. */
    average: z.number().nullable(),
    waitingSince: z.date().nullable(),
  }),
});

export const handInSchema = z.object({
  id: z.string(),
  person: personSchema,
  work: workRefSchema,
  handedInAt: z.date(),
  tests: testsSchema.nullable(),
  /** The mark a person gave, without the points of the tests. */
  own: z.number().int().nullable(),
  /** Marked by the tests alone. */
  isByTests: z.boolean(),
});

export const markingListSchema = z.object({
  items: z.array(handInSchema),
  total: z.number().int(),
  page: z.number().int(),
  limit: z.number().int(),
  totalPages: z.number().int(),
});

/** Everything handed in for one assignment, in the order to mark it. */
export const markingQueueSchema = z.object({
  work: workRefSchema.extend({
    details: z.string().nullable(),
    detailsJson: z.unknown(),
    mode: z.enum(submissionMode),
    hasProject: z.boolean(),
  }),
  items: z.array(
    z.object({
      id: z.string(),
      person: personSchema,
      handedInAt: z.date(),
      tests: testsSchema.nullable(),
      isMarked: z.boolean(),
      isByTests: z.boolean(),
      /** What a person gave, `null` before that. */
      own: z.number().nullable(),
      byTests: totalSchema.nullable(),
      words: z.string(),
      /** Whoever wrote the words agreed that the student may show them. */
      mayShow: z.boolean(),
      link: z.string().nullable(),
      attempt: z.number().int(),
      attempts: z.number().int(),
    }),
  ),
  /** Sentences the viewer used before, the most frequent ones first. */
  sentences: z.array(z.string()),
});

export const saveMarkSchema = z.object({
  submissionId: idSchema,
  /** `null` takes the mark back, without a score it stays as it is. */
  score: z.number().int().min(0).max(MOST_POINTS).nullish(),
  words: z.string().trim().max(4000),
  /** Left out, a yes from before stays only if the words stay the same. */
  mayShow: z.boolean().optional(),
});

export type MarkingOverview = z.infer<typeof markingOverviewSchema>;
export type MarkingList = z.infer<typeof markingListSchema>;
export type MarkingListInput = z.output<typeof markingListInputSchema>;
export type MarkingQueue = z.infer<typeof markingQueueSchema>;
export type SaveMark = z.output<typeof saveMarkSchema>;
