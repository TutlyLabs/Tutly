import { z } from "zod";

import { submissionMode } from "@tutly/db/browser";

import { refSchema } from "./classroom";
import { assignmentIdSchema, courseIdSchema, paginationSchema } from "./common";
import { personSchema } from "./home";

const count = z.number().int();

export const staffWorkRowSchema = refSchema.extend({
  courseId: z.string(),
  classNumber: count.nullable(),
  mode: z.enum(submissionMode),
  /** Only the tests that students can see. */
  tests: count,
  hasText: z.boolean(),
  /** Students, not attempts. Of a mentor, the own ones. */
  handedIn: count,
});

export const staffWorkCourseSchema = refSchema.extend({
  isOver: z.boolean(),
  students: count,
  assignments: count,
  /** As on the page for marking, so without what waits for over a month. */
  toMark: count,
  /** Students who have not handed in anything in this course. */
  withoutWork: count,
});

export const staffWorkOverviewSchema = z.object({
  /** The newest first. */
  courses: z.array(staffWorkCourseSchema),
  /** Of the courses that still run: the latest class first. */
  work: z.array(staffWorkRowSchema),
});

export const staffWorkOfSchema = z.object({
  courseIds: z.array(courseIdSchema).min(1).max(20),
});

export const staffTestSchema = z.object({
  /** The whole title, as the runner reports it. */
  id: z.string(),
  name: z.string(),
  isHidden: z.boolean(),
  /** Of the last run of each student that had this test. */
  passed: count,
  total: count,
});

export const staffWorkPageSchema = refSchema.extend({
  course: refSchema,
  class: refSchema.extend({ number: count.nullable() }).nullable(),
  mode: z.enum(submissionMode),
  addedAt: z.date(),
  dueDate: z.date().nullable(),
  attempts: count.nullable(),
  link: z.string().nullable(),
  details: z.string().nullable(),
  detailsJson: z.unknown(),
  students: count,
  handedIn: count,
  /** As on the page for marking, so without what waits for over a month. */
  toMark: count,
  withoutMark: count,
  /** Of the marks a person gave, out of 10. */
  average: z.number().nullable(),
  /** Students whose work was tested, and how many of them pass everything. */
  tested: count,
  allPassed: count,
  /** Students whose code does not even start. */
  broken: count,
  /** What fewest pass comes first, then what nobody has run yet. */
  tests: z.array(staffTestSchema),
});

export const missingWorkInputSchema = paginationSchema.extend({
  assignmentId: assignmentIdSchema,
  search: z.string().trim().max(100).optional(),
});

export const missingWorkSchema = z.object({
  items: z.array(
    z.object({
      person: personSchema,
      /** The last change to what they are writing, if they have begun. */
      startedAt: z.date().nullable(),
    }),
  ),
  total: count,
  page: count,
  limit: count,
  totalPages: count,
});

export const failuresInputSchema = z.object({
  assignmentId: assignmentIdSchema,
  test: z.string().min(1).max(1000),
});

export const failuresSchema = z.object({
  total: count,
  /** The most common first. */
  reasons: z.array(z.object({ text: z.string(), count })),
  people: z.array(z.object({ person: personSchema, submissionId: z.string() })),
});

export type StaffWorkPage = z.infer<typeof staffWorkPageSchema>;
export type MissingWork = z.infer<typeof missingWorkSchema>;
export type MissingWorkInput = z.output<typeof missingWorkInputSchema>;
export type Failures = z.infer<typeof failuresSchema>;
export type StaffWorkRow = z.infer<typeof staffWorkRowSchema>;
export type StaffWorkOverview = z.infer<typeof staffWorkOverviewSchema>;
