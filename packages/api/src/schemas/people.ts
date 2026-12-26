import { z } from "zod";

import { refSchema } from "./classroom";
import {
  courseIdSchema,
  paginationSchema,
  userIdSchema,
  usernameSchema,
} from "./common";
import { personSchema } from "./home";

const count = z.number().int();
const search = z.string().trim().max(100).optional();

/** Those an instructor looks after. Admins are managed elsewhere. */
export const PEOPLE_ROLES = ["STUDENT", "MENTOR", "INSTRUCTOR"] as const;
const roleSchema = z.enum(PEOPLE_ROLES);

/** `temporary`: a first password that nobody has used yet. */
export const passwordStateSchema = z.enum(["none", "temporary", "own"]);

export const EVERYBODY_GROUPS = [
  "all",
  "mentors",
  "withoutCourse",
  "cannotSignIn",
] as const;

export const everybodyInputSchema = paginationSchema.extend({
  group: z.enum(EVERYBODY_GROUPS).default("all"),
  search,
});

export const everybodySchema = z.object({
  items: z.array(
    z.object({
      person: personSchema,
      role: roleSchema,
      courses: z.array(refSchema),
      /** The last sign-in. */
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

export const cannotSignInInputSchema = z.object({
  courseId: courseIdSchema.optional(),
});

/** All of them at once, because all are chosen at first. */
export const cannotSignInSchema = z.array(
  z.object({
    person: personSchema,
    /** They have a first password already, and have not used it. */
    hasUnused: z.boolean(),
  }),
);

export const onePersonSchema = z.object({
  person: personSchema,
  email: z.string().nullable(),
  mobile: z.string().nullable(),
  role: roleSchema,
  lastHere: z.date().nullable(),
  isDisabled: z.boolean(),
  password: passwordStateSchema,
  courses: z.array(
    refSchema.extend({
      since: z.date(),
      mentor: personSchema.nullable(),
      /** Of a student in this course. */
      attended: count,
      held: count,
      handedIn: count,
      work: count,
    }),
  ),
});

const nameSchema = z.string().trim().min(1, "Type a name").max(100);
const emailSchema = z.email("This is not an email address").max(200);

export const savePersonSchema = z.object({
  id: userIdSchema,
  name: nameSchema,
  username: usernameSchema.trim().max(50),
  /** Not everybody at a school has one. */
  email: emailSchema.nullable(),
  role: roleSchema,
});

/** One row of a list as somebody typed it, so nothing in it is certain. */
export const listedPersonSchema = z.object({
  /** Its place in the list, for messages about it. */
  row: count.min(1),
  username: z.string().trim().max(200),
  name: z.string().trim().max(200),
  email: z.string().trim().max(300),
});
const listedPeopleSchema = z.array(listedPersonSchema).min(1).max(2000);

export const checkListSchema = z.object({ rows: listedPeopleSchema });

export const checkedListSchema = z.array(
  z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("new") }),
    z.object({ kind: z.literal("known"), person: personSchema }),
    z.object({
      kind: z.literal("problem"),
      /** For the person at the screen, without the row. */
      text: z.string(),
    }),
  ]),
);

export const createPeopleSchema = z.object({
  role: roleSchema,
  rows: listedPeopleSchema,
});

export const createdPeopleSchema = z.array(personSchema);

export type Everybody = z.infer<typeof everybodySchema>;
export type EverybodyInput = z.output<typeof everybodyInputSchema>;
export type CannotSignIn = z.infer<typeof cannotSignInSchema>;
export type OnePerson = z.infer<typeof onePersonSchema>;
export type SavePerson = z.output<typeof savePersonSchema>;
export type ListedPerson = z.output<typeof listedPersonSchema>;
export type CheckedList = z.infer<typeof checkedListSchema>;
export type CreatePeople = z.output<typeof createPeopleSchema>;
