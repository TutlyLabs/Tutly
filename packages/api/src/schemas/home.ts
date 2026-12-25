import { z } from "zod";

/** Some of the viewer's courses. Without it, all of them. */
export const chosenCoursesSchema = z
  .object({ courseIds: z.array(z.string()).max(500) })
  .optional();

export const personSchema = z.object({
  /** Decides the colour of the picture. */
  id: z.string(),
  username: z.string(),
  name: z.string(),
  image: z.string().nullable(),
});

export const teachingSchema = z.object({
  /** Courses that have not ended. */
  courses: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      students: z.number().int(),
    }),
  ),
  /** Held until now, the latest first. */
  classes: z.array(
    z.object({
      id: z.string(),
      courseId: z.string(),
      /**
       * From the title, or the place in a course where no title has a number.
       * `null` for one in between, such as a class for questions.
       */
      number: z.number().int().nullable(),
      title: z.string(),
      heldAt: z.date(),
      hasRecording: z.boolean(),
      hasAttendance: z.boolean(),
      hasAssignment: z.boolean(),
    }),
  ),
});

const attendanceMarkSchema = z.enum(["THERE", "EARLY", "AWAY"]);

export const needSchema = z.object({
  person: personSchema,
  courseId: z.string(),
  reason: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("MISSED"), inARow: z.number().int() }),
    /** `lastWork`: the title of the last assignment handed in. */
    z.object({ kind: z.literal("STOPPED"), lastWork: z.string() }),
  ]),
  /** At most five classes, the oldest first. */
  last: z.array(attendanceMarkSchema).max(5),
});

export const peopleSchema = z.object({
  /** Only mentors where something is open. */
  mentors: z.array(
    z.object({
      person: personSchema,
      /** Handed in lately and without a mark. */
      toMark: z.number().int(),
      since: z.date().nullable(),
      /** The old pile. */
      older: z.number().int(),
      /** Own students who missed the last three classes or more. */
      missing: z.number().int(),
    }),
  ),
  lookAt: z.array(needSchema).max(3),
});

export const questionsSchema = z
  .array(
    z.object({
      id: z.string(),
      text: z.string(),
      person: personSchema,
      courseId: z.string(),
      askedAt: z.date(),
    }),
  )
  .max(3);

export type Teaching = z.infer<typeof teachingSchema>;
export type Need = z.infer<typeof needSchema>;
export type People = z.infer<typeof peopleSchema>;
export type Questions = z.infer<typeof questionsSchema>;
