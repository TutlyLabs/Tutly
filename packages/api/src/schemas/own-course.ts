import { z } from "zod";

import { classIdSchema, courseIdSchema } from "./common";

export const OWN_COURSE_LIMITS = {
  /** Of one student. */
  courses: 100,
  /** Of one course. */
  classes: 300,
  title: 200,
  perWeek: 50,
  /** Looked up at once. */
  links: 25,
} as const;

const titleSchema = z.string().trim().min(1).max(OWN_COURSE_LIMITS.title);
const linkSchema = z.string().trim().min(1).max(2_000);

const fields = {
  title: titleSchema,
  /** Whom the videos are from. */
  madeBy: titleSchema.nullable(),
  /** Classes a week. Without it the course is not on the daily list. */
  perWeek: z.number().int().min(1).max(OWN_COURSE_LIMITS.perWeek).nullable(),
};

export const createOwnCourseSchema = z.object({
  ...fields,
  classes: z
    .array(z.object({ link: linkSchema, title: titleSchema }))
    .min(1)
    .max(OWN_COURSE_LIMITS.classes),
});
export type NewOwnCourse = z.infer<typeof createOwnCourseSchema>;

export const changeOwnCourseSchema = z
  .object(fields)
  .partial()
  .extend({
    courseId: courseIdSchema,
    /** All classes in their order. One that is left out is removed. */
    classes: z
      .array(
        z.union([
          z.object({ id: classIdSchema, title: titleSchema }),
          z.object({ link: linkSchema, title: titleSchema }),
        ]),
      )
      .min(1)
      .max(OWN_COURSE_LIMITS.classes)
      .optional(),
  });
export type OwnCourseChange = z.infer<typeof changeOwnCourseSchema>;

export const lookUpSchema = z.object({
  links: z.array(linkSchema).min(1).max(OWN_COURSE_LIMITS.links),
});

export const foundVideoSchema = z.object({
  link: z.string(),
  /** What it is, `null` for a page that is none of it. */
  kind: z.enum(["YOUTUBE", "DRIVE", "PLAYLIST"]).nullable(),
  title: z.string().nullable(),
  madeBy: z.string().nullable(),
  access: z.enum(["OPEN", "PRIVATE", "MISSING", "UNKNOWN"]),
});
export type FoundVideo = z.infer<typeof foundVideoSchema>;

const lengthSchema = z.number().int().nonnegative().nullable();

export const ownCourseRowSchema = z.object({
  id: z.string(),
  title: z.string(),
  madeBy: z.string().nullable(),
  perWeek: z.number().int().nullable(),
  total: z.number().int(),
  done: z.number().int(),
  lastAt: z.date().nullable(),
});
export type OwnCourseRow = z.infer<typeof ownCourseRowSchema>;

export const ownClassSchema = z.object({
  id: z.string(),
  number: z.number().int(),
  title: z.string(),
  /** Known once it was played. */
  lengthSec: lengthSchema,
  doneAt: z.date().nullable(),
  lastAt: z.date().nullable(),
  /** The place where the student stopped. */
  resumeAtSec: lengthSchema,
  percent: z.number().int().nullable(),
});
export type OwnClass = z.infer<typeof ownClassSchema>;

export const ownCoursePageSchema = ownCourseRowSchema
  .pick({ id: true, title: true, madeBy: true, perWeek: true })
  .extend({
    isShared: z.boolean(),
    classes: z.array(ownClassSchema),
    nextClassId: z.string().nullable(),
    notes: z.array(
      z.object({
        classId: z.string(),
        number: z.number().int(),
        text: z.string(),
      }),
    ),
  });
export type OwnCoursePage = z.infer<typeof ownCoursePageSchema>;

/** Behind the link: the classes and a first name, nothing else. */
export const sharedCourseSchema = z.object({
  title: z.string(),
  madeBy: z.string().nullable(),
  perWeek: z.number().int().nullable(),
  sharedBy: z.string(),
  classes: z.array(
    z.object({
      title: z.string(),
      lengthSec: lengthSchema,
      /** To play it without an account. */
      src: z.string().nullable(),
    }),
  ),
});
export type SharedCourse = z.infer<typeof sharedCourseSchema>;
