import { z } from "zod";

import { submissionMode } from "@tutly/db/browser";

import { refSchema } from "./classroom";
import { courseIdSchema } from "./common";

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

export type StaffWorkRow = z.infer<typeof staffWorkRowSchema>;
export type StaffWorkOverview = z.infer<typeof staffWorkOverviewSchema>;
