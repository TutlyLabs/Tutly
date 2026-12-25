import { z } from "zod";

import { ClassType } from "@tutly/db/browser";
import { isDayKey } from "@tutly/utils/engagement";

/** An India day. */
export const daySchema = z.string().refine(isDayKey, "Use YYYY-MM-DD");

/** A course or a folder. */
export const refSchema = z.object({ id: z.string(), title: z.string() });

/** `RECORDING` also covers a live class that has ended and has one. */
export const stageSchema = z.enum([
  "UPCOMING",
  "LIVE",
  "ENDED_WITHOUT_RECORDING",
  "PROCESSING",
  "FAILED",
  "RECORDING",
  "NO_VIDEO",
]);

/**
 * The caller's strongest record of a class. `NONE` is not "missed": nobody took
 * attendance, or nothing is known. `DONE` is the student's own word.
 */
export const classRecordSchema = z.enum([
  "DONE",
  "ATTENDED",
  "OPENED",
  "MISSED",
  "NONE",
]);

export const classMapSchema = z.object({
  course: refSchema,
  classes: z.array(
    z.object({
      id: z.string(),
      number: z.number().int(),
      title: z.string(),
      folder: refSchema.nullable(),
      day: daySchema,
      type: z.enum(ClassType),
      stage: stageSchema,
      startsAt: z.date().nullable(),
      /** Assumed two hours after the start when staff left it out. */
      endsAt: z.date().nullable(),
      record: classRecordSchema,
    }),
  ),
  /** The next class for the caller; the home page follows the same rule. */
  nextClassId: z.string().nullable(),
});

export type Stage = z.infer<typeof stageSchema>;
export type ClassRecord = z.infer<typeof classRecordSchema>;
export type ClassMap = z.infer<typeof classMapSchema>;
