import { z } from "zod";

import { personSchema } from "./home";

export const findInput = z.object({ query: z.string().trim().min(1).max(100) });

export const foundSchema = z.object({
  courses: z.array(z.object({ id: z.string(), title: z.string() })),
  classes: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      number: z.number().int().nullable(),
      heldAt: z.date(),
      courseId: z.string(),
      courseTitle: z.string(),
    }),
  ),
  assignments: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      classNumber: z.number().int().nullable(),
      courseTitle: z.string(),
    }),
  ),
  /** Empty for students. */
  people: z.array(
    z.object({
      person: personSchema,
      /** Of a student, the newest that both share. `null` for a mentor. */
      courseId: z.string().nullable(),
    }),
  ),
});

export type Found = z.infer<typeof foundSchema>;
