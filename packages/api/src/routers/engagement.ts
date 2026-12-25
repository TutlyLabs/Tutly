import { z } from "zod";

import { PointEventKind } from "@tutly/db/browser";
import { PACES } from "@tutly/utils/engagement";

import {
  courseProcedure,
  memberProcedure,
  notBuilt,
} from "../lib/engagement/procedures";
import { usernameSchema } from "../schemas/common";
import {
  cursorInput,
  daySchema,
  nextCursorSchema,
  okSchema,
  weekDaySchema,
} from "../schemas/engagement";
import { createTRPCRouter, permissionProcedure } from "../trpc";

const paceSchema = z.literal([...PACES]);

const settingsSchema = z.object({
  hiddenFromRankings: z.boolean(),
  nickname: z.string().trim().min(2).max(30).nullable(),
  /** Minutes after midnight in India; `null` means no reminder. */
  reminderMinute: z.number().int().min(0).max(1439).nullable(),
});

export const engagementRouter = createTRPCRouter({
  points: memberProcedure("engagement", "read", "engagement.points")
    .output(
      z.object({ thisWeek: z.number().int(), lifetime: z.number().int() }),
    )
    .query(notBuilt),

  /** "How I earned this". */
  history: memberProcedure("engagement", "read", "engagement.points")
    .input(cursorInput)
    .output(
      z.object({
        items: z.array(
          z.object({
            id: z.string(),
            kind: z.enum(PointEventKind),
            points: z.number().int(),
            day: daySchema,
            courseId: z.string().nullable(),
            title: z.string(),
            reason: z.string().nullable(),
          }),
        ),
        nextCursor: nextCursorSchema,
      }),
    )
    .query(notBuilt),

  streak: memberProcedure("engagement", "read", "engagement.streak")
    .output(
      z.object({
        /** Active days in the current unbroken run. */
        run: z.number().int(),
        bestRun: z.number().int(),
        pace: paceSchema,
        /** Set when a different pace starts next Monday. */
        nextPace: paceSchema.nullable(),
        hasChosenPace: z.boolean(),
        week: z.object({
          weekKey: daySchema,
          target: z.number().int(),
          activeDays: z.number().int(),
          days: z.array(weekDaySchema).length(7),
        }),
      }),
    )
    .query(notBuilt),

  setPace: memberProcedure("engagement", "update", "engagement.streak")
    .input(z.object({ pace: paceSchema }))
    .output(z.object({ pace: paceSchema, fromWeek: daySchema }))
    .mutation(notBuilt),

  settings: permissionProcedure("engagement", "read")
    .output(settingsSchema)
    .query(notBuilt),

  updateSettings: permissionProcedure("engagement", "update")
    .input(settingsSchema.partial())
    .output(settingsSchema)
    .mutation(notBuilt),

  /** `null` unless the student is returning after a break. */
  comeback: memberProcedure("engagement", "read", "engagement.comeback")
    .output(
      z
        .object({
          lastActiveDay: daySchema.nullable(),
          bestRun: z.number().int(),
          bonusPoints: z.number().int(),
          steps: z.array(
            z.object({
              kind: z.enum(["QUESTION", "RECORDING", "ASSIGNMENT"]),
              courseId: z.string(),
              refId: z.string(),
              title: z.string(),
              dueAt: z.date().nullable(),
              isDone: z.boolean(),
            }),
          ),
        })
        .nullable(),
    )
    .query(notBuilt),

  /** Staff correction; the student sees the reason. */
  adjustPoints: courseProcedure(
    "engagement",
    "adjust",
    "engagement.points",
    "manage",
  )
    .input(
      z.object({
        username: usernameSchema,
        points: z.number().int().min(-500).max(-1),
        reason: z.string().trim().min(5).max(300),
      }),
    )
    .output(okSchema)
    .mutation(notBuilt),
});
