import { z } from "zod";

import { courseIdSchema, usernameSchema } from "./common";
import { personSchema } from "./home";

const count = z.number().int();

export const courseMentorsSchema = z.array(
  z.object({
    person: personSchema,
    students: count,
    /** Handed in lately and without a mark. */
    toMark: count,
    lastHere: z.date().nullable(),
  }),
);

export const outsidersInput = z.object({
  courseId: courseIdSchema,
  role: z.enum(["STUDENT", "MENTOR"]),
  search: z.string().trim().max(100).default(""),
});

export const outsidersSchema = z.object({
  /** At most fifty, by name. */
  items: z.array(personSchema),
  total: count,
});

export const addPeopleInput = z.object({
  courseId: courseIdSchema,
  usernames: z.array(usernameSchema).min(1).max(1000),
});

/** Without the word itself: "Section A" is "A", and so is "a". */
export const sectionSchema = z
  .string()
  .trim()
  .transform((name) => name.replace(/^section\s+/i, "").replace(/\s+/g, " "))
  .transform((name) => (/^[a-z]\d*$/.test(name) ? name.toUpperCase() : name))
  .pipe(z.string().min(1).max(20));

export const setSectionInput = z.object({
  courseId: courseIdSchema,
  /** `null` takes them out of their section. */
  section: sectionSchema.nullable(),
  /** One student each, as copied from a sheet. */
  lines: z.array(z.string().trim().min(1).max(500)).min(1).max(1000),
});

export const setSectionSchema = z.object({
  section: z.string().nullable(),
  changed: count,
  unknown: z.array(z.string()),
});

export const giveMentorsInput = z.object({
  courseId: courseIdSchema,
  groups: z
    .array(
      z.object({
        /** `null` takes the mentor away. */
        mentorUsername: usernameSchema.nullable(),
        usernames: z.array(usernameSchema).min(1).max(1000),
      }),
    )
    .min(1)
    .max(100),
});

export type CourseMentors = z.infer<typeof courseMentorsSchema>;
export type Outsiders = z.infer<typeof outsidersSchema>;
export type OutsidersInput = z.output<typeof outsidersInput>;
export type AddPeople = z.output<typeof addPeopleInput>;
export type SetSection = z.output<typeof setSectionInput>;
export type GiveMentors = z.output<typeof giveMentorsInput>;
