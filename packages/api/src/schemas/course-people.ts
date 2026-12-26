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
export type GiveMentors = z.output<typeof giveMentorsInput>;
