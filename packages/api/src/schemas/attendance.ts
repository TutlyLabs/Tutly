import { z } from "zod";

import { withoutEmail } from "@tutly/utils/attendance";

import { classIdSchema, courseIdSchema, usernameSchema } from "./common";

const momentSchema = z.iso.datetime({ offset: true }).nullable();

/** The browser has removed email addresses already; this is the second lock. */
const typedNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .transform((name) => withoutEmail(name) || "No name");

const joinSchema = z.object({
  name: typedNameSchema,
  minutes: z.number().min(0).max(1440),
  from: momentSchema,
  to: momentSchema,
});
const joinsSchema = z.array(joinSchema).min(1).max(200);

const openNameSchema = z.object({ name: typedNameSchema, joins: joinsSchema });
const settledNameSchema = z.object({
  name: typedNameSchema,
  username: usernameSchema,
});

export const uploadContextSchema = z.object({ courseId: courseIdSchema });

export const saveReportSchema = z
  .object({
    classId: classIdSchema,
    /** People who stayed this many minutes count as present. */
    presentFrom: z.number().int().min(1).max(600),
    /** For a class that has attendance. Ask staff before sending the others. */
    ifUploaded: z.enum(["REFUSE", "REPLACE", "ADD"]).default("REFUSE"),
    people: z
      .array(z.object({ username: usernameSchema, joins: joinsSchema }))
      .max(3000),
    /** Names nobody has placed yet. They are kept, so that this can wait. */
    open: z.array(openNameSchema).max(1000).default([]),
    /** Names that staff placed by hand, to be remembered for the next upload. */
    settled: z.array(settledNameSchema).max(1000).default([]),
  })
  .refine(({ people, open }) => people.length + open.length > 0, {
    message: "The report names nobody",
  });

/** What `Class.attendanceReport` holds. */
export const attendanceReportSchema = z.object({
  by: z.string(),
  at: z.string(),
  presentFrom: z.number(),
  open: z.array(openNameSchema),
  settled: z.array(settledNameSchema),
});

export type SaveReport = z.output<typeof saveReportSchema>;
export type AttendanceReport = z.infer<typeof attendanceReportSchema>;
