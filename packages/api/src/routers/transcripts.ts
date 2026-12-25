import { z } from "zod";

import { TranscriptSource, TranscriptStatus } from "@tutly/db/browser";

import {
  classProcedure,
  courseProcedure,
  notBuilt,
} from "../lib/engagement/procedures";
import { okSchema } from "../schemas/engagement";
import { createTRPCRouter } from "../trpc";

const FEATURE = "engagement.transcripts";

const languageSchema = z.string().min(2).max(16);

const segmentSchema = z.object({
  startSec: z.number().min(0),
  endSec: z.number().min(0),
  text: z.string(),
});

export const transcriptsRouter = createTRPCRouter({
  /** `null` when this class has none, or staff turned it off. */
  get: classProcedure("transcript", "read", FEATURE)
    .input(z.object({ language: languageSchema.optional() }))
    .output(
      z
        .object({
          language: z.string(),
          languages: z.array(z.string()),
          status: z.enum(TranscriptStatus),
          source: z.enum(TranscriptSource),
          segments: z.array(segmentSchema),
        })
        .nullable(),
    )
    .query(notBuilt),

  update: classProcedure("transcript", "update", FEATURE, "manage")
    .input(
      z.object({
        language: languageSchema,
        segments: z.array(segmentSchema).max(20_000),
      }),
    )
    .output(okSchema)
    .mutation(notBuilt),

  setVisible: classProcedure("transcript", "update", FEATURE, "manage")
    .input(z.object({ isVisible: z.boolean() }))
    .output(okSchema)
    .mutation(notBuilt),

  /** Prepares it again after a failure or a changed list of terms. */
  prepare: classProcedure("transcript", "update", FEATURE, "manage")
    .output(okSchema)
    .mutation(notBuilt),

  setTerms: courseProcedure("transcript", "update", FEATURE, "manage")
    .input(
      z.object({ terms: z.array(z.string().trim().min(1).max(60)).max(500) }),
    )
    .output(okSchema)
    .mutation(notBuilt),

  /** Copies an embedded file into the player, which adds resume and captions. */
  moveToPlayer: classProcedure(
    "video",
    "create",
    "engagement.classPage",
    "manage",
  )
    .output(z.object({ videoId: z.string() }))
    .mutation(notBuilt),
});
