import { z } from "zod";

import { writeToMissing } from "../lib/exercises/write-to-missing";
import { defineJob } from "./define";

/** A message of a teacher to everybody who has not handed in an exercise. */
export const writeToStudents = defineJob({
  name: "exercises.write-to-missing",
  lane: "bulk",
  input: z.object({
    exerciseId: z.string(),
    senderId: z.string(),
    courseId: z.string(),
    mentorUsername: z.string().optional(),
    text: z.string(),
    key: z.string(),
  }),

  run: (input, { db }) => writeToMissing(db, input),
});
