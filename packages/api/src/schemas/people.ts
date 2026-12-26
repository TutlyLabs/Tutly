import { z } from "zod";

import { refSchema } from "./classroom";
import { courseIdSchema, paginationSchema, usernameSchema } from "./common";
import { personSchema } from "./home";

const count = z.number().int();
const search = z.string().trim().max(100).optional();

export const COURSE_GROUPS = [
  "all",
  "withoutMentor",
  /** Not here for two weeks. */
  "away",
  "never",
] as const;

export const coursePeopleInputSchema = paginationSchema.extend({
  courseId: courseIdSchema,
  group: z.enum(COURSE_GROUPS).default("all"),
  search,
});

export const studentRowSchema = z.object({
  person: personSchema,
  mentor: personSchema.nullable(),
  /** The last sign-in, class or hand-in. */
  lastHere: z.date().nullable(),
});

export const coursePeopleSchema = z.object({
  items: z.array(studentRowSchema),
  total: count,
  page: count,
  limit: count,
  totalPages: count,
  counts: z.record(z.enum(COURSE_GROUPS), count),
});

export const courseMentorsSchema = z.array(
  z.object({
    person: personSchema,
    students: count,
    toMark: count,
    lastHere: z.date().nullable(),
  }),
);

/** Everybody at once, to give them a mentor. */
export const withoutMentorSchema = z.array(personSchema);

export const setMentorsSchema = z.object({
  courseId: courseIdSchema,
  students: z
    .array(
      z.object({
        username: usernameSchema,
        /** `null` takes the mentor away. */
        mentorUsername: usernameSchema.nullable(),
      }),
    )
    .min(1)
    .max(2000),
});

export const EVERYBODY_GROUPS = ["all", "mentors", "withoutCourse"] as const;

export const everybodyInputSchema = paginationSchema.extend({
  group: z.enum(EVERYBODY_GROUPS).default("all"),
  search,
});

export const everybodySchema = z.object({
  items: z.array(
    z.object({
      person: personSchema,
      role: z.enum(["STUDENT", "MENTOR", "INSTRUCTOR"]),
      courses: z.array(refSchema),
      lastHere: z.date().nullable(),
      isDisabled: z.boolean(),
    }),
  ),
  total: count,
  page: count,
  limit: count,
  totalPages: count,
  counts: z.record(z.enum(EVERYBODY_GROUPS), count),
});

export type CoursePeople = z.infer<typeof coursePeopleSchema>;
export type CoursePeopleInput = z.output<typeof coursePeopleInputSchema>;
export type CourseMentors = z.infer<typeof courseMentorsSchema>;
export type SetMentors = z.output<typeof setMentorsSchema>;
export type Everybody = z.infer<typeof everybodySchema>;
export type EverybodyInput = z.output<typeof everybodyInputSchema>;
