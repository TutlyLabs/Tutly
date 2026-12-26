import { z } from "zod";

import { BookMarkCategory } from "@tutly/db/browser";

import { refSchema } from "./classroom";
import { courseIdSchema, idSchema } from "./common";

const count = z.number().int();

export const savedTabs = ["all", "notes", "bookmarks"] as const;

export const savedInput = z.object({
  tab: z.enum(savedTabs).default("all"),
  courseId: courseIdSchema.optional(),
  /** A note must carry every one. */
  tags: z.array(z.string()).max(20).default([]),
  search: z.string().trim().max(100).optional(),
  limit: z.number().int().min(1).max(300).default(10),
});

export const savedSchema = z.object({
  /** The newest change first, each thing once. */
  items: z.array(
    z.object({
      objectId: z.string(),
      category: z.nativeEnum(BookMarkCategory),
      /** `null` when it is gone, or not open to the reader any more. */
      place: z
        .object({
          title: z.string(),
          /** Of the class. */
          number: count.nullable(),
          classId: z.string().nullable(),
          course: refSchema,
        })
        .nullable(),
      /** Of a question. */
      answers: count.nullable(),
      savedAt: z.date().nullable(),
      note: z
        .object({
          description: z.string().nullable(),
          descriptionJson: z.unknown(),
          tags: z.array(z.string()),
          updatedAt: z.date(),
        })
        .nullable(),
    }),
  ),
  /** Of this list. */
  total: count,
  /** Of everything, whatever is searched for. */
  counts: z.object({ all: count, notes: count, bookmarks: count }),
  courses: z.array(refSchema),
  tags: z.array(z.object({ tag: z.string(), count })),
});

export const setTagsInput = z.object({
  objectId: idSchema,
  tags: z.array(z.string().trim().min(1).max(40)).max(20),
});

export type SavedInput = z.output<typeof savedInput>;
export type SavedList = z.infer<typeof savedSchema>;
