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

export const weekDaySchema = z.object({
  day: daySchema,
  isActive: z.boolean(),
  /** Why the day does not count against the student. */
  protectedBy: z.enum(["HOLIDAY", "NO_CLASSES", "NOT_ENROLLED"]).nullable(),
});

export const okSchema = z.object({ ok: z.literal(true) });
