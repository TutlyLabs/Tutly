import { z } from "zod";

import { isDayKey } from "@tutly/utils/engagement";

import { idSchema } from "./common";

export const daySchema = z.string().refine(isDayKey, "Use YYYY-MM-DD");

/** Newest first; pass `nextCursor` back to continue. */
export const cursorInput = z.object({
  cursor: idSchema.optional(),
  limit: z.number().int().min(1).max(50).default(20),
});
export const nextCursorSchema = z.string().nullable();

/** A person shown to classmates. */
export const personSchema = z.object({
  username: z.string(),
  name: z.string(),
  image: z.string().nullable(),
});

/**
 * One line of a ranking. `name` is the nickname when there is one, so the
 * account stays out of it; only staff receive `student`.
 */
export const rankRowSchema = z.object({
  key: z.string(),
  place: z.number().int(),
  name: z.string(),
  image: z.string().nullable(),
  points: z.number().int(),
  isMe: z.boolean(),
  student: personSchema.nullable(),
});

export const weekDaySchema = z.object({
  day: daySchema,
  isActive: z.boolean(),
  /** Why the day does not count against the student. */
  protectedBy: z.enum(["HOLIDAY", "EXAM", "NOT_ENROLLED"]).nullable(),
});

export const chapterSchema = z.object({
  atSec: z.number().int().min(0),
  title: z.string().trim().min(1).max(120),
});

export const okSchema = z.object({ ok: z.literal(true) });
