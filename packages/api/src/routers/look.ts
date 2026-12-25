import { z } from "zod";

import { AvatarStyle } from "@tutly/db/browser";

import { memberProcedure, notBuilt } from "../lib/engagement/procedures";
import { usernameSchema } from "../schemas/common";
import { createTRPCRouter } from "../trpc";

const FEATURE = "engagement.looks";

const itemSchema = z.string().min(1).max(60).nullable();

/** `null` means the default for the account. */
const avatarSchema = z.object({
  avatarStyle: z.enum(AvatarStyle).nullable(),
  letter: z.string().min(1).max(8).nullable(),
  script: itemSchema,
  colour: itemSchema,
  pattern: itemSchema,
  shape: itemSchema,
  frame: itemSchema,
});

const lookSchema = avatarSchema.extend({
  cover: itemSchema,
  editorTheme: itemSchema,
  accent: itemSchema,
  cardStyle: itemSchema,
});

export const lookRouter = createTRPCRouter({
  mine: memberProcedure("achievement", "read", FEATURE)
    .output(
      z.object({
        look: lookSchema,
        unlocked: z.array(
          z.object({
            itemKey: z.string(),
            source: z.string(),
            expiresAt: z.date().nullable(),
            isNew: z.boolean(),
          }),
        ),
      }),
    )
    .query(notBuilt),

  /** Refuses an item that is neither free nor unlocked. */
  update: memberProcedure("achievement", "update", FEATURE)
    .input(lookSchema.partial())
    .output(lookSchema)
    .mutation(notBuilt),

  /** For the avatars on one screen, within the caller's organisation. */
  avatars: memberProcedure("achievement", "read", FEATURE)
    .input(z.object({ usernames: z.array(usernameSchema).min(1).max(100) }))
    .output(z.array(avatarSchema.extend({ username: z.string() })))
    .query(notBuilt),
});
