import { z } from "zod";

import {
  courseProcedure,
  memberProcedure,
  notBuilt,
} from "../lib/engagement/procedures";
import {
  cursorInput,
  daySchema,
  nextCursorSchema,
  okSchema,
  personSchema,
  rankRowSchema,
} from "../schemas/engagement";
import { createTRPCRouter } from "../trpc";

const standingSchema = z.object({
  weekKey: daySchema,
  tier: z.number().int(),
  tierCount: z.number().int(),
  courseId: z.string().nullable(),
  /** How many places from the top move up when the week closes. */
  movingUp: z.number().int(),
  rows: z.array(rankRowSchema),
});

const resultSchema = z.object({
  weekKey: daySchema,
  tier: z.number().int(),
  place: z.number().int().nullable(),
  points: z.number().int(),
  groupSize: z.number().int(),
  movedUp: z.boolean(),
});

export const leagueRouter = createTRPCRouter({
  current: memberProcedure("league", "read", "engagement.league")
    .output(
      z.discriminatedUnion("status", [
        z.object({
          status: z.enum(["NOT_JOINED", "HIDDEN", "TOO_FEW", "PAUSED"]),
          weekKey: daySchema,
          endsAt: z.date(),
          points: z.number().int(),
        }),
        z.object({
          status: z.literal("JOINED"),
          endsAt: z.date(),
          standing: standingSchema,
        }),
      ]),
    )
    .query(notBuilt),

  /** Last closed week, until `markResultSeen`. */
  lastResult: memberProcedure("league", "read", "engagement.league")
    .output(
      z
        .object({
          result: resultSchema,
          podium: z.array(rankRowSchema).max(3),
          isSeen: z.boolean(),
        })
        .nullable(),
    )
    .query(notBuilt),

  markResultSeen: memberProcedure("engagement", "update", "engagement.league")
    .input(z.object({ weekKey: daySchema }))
    .output(okSchema)
    .mutation(notBuilt),

  history: memberProcedure("league", "read", "engagement.league")
    .input(cursorInput)
    .output(
      z.object({ items: z.array(resultSchema), nextCursor: nextCursorSchema }),
    )
    .query(notBuilt),

  /** Students see members who earned points; mentors see everyone. */
  mentorGroup: courseProcedure("league", "read", "engagement.groupBoards")
    .output(
      z
        .object({
          weekKey: daySchema,
          mentor: personSchema,
          average: z.number(),
          lastWeekAverage: z.number().nullable(),
          otherGroups: z.array(
            z.object({ mentor: personSchema, average: z.number() }),
          ),
          /** Empty for a group under five. */
          rows: z.array(rankRowSchema),
        })
        .nullable(),
    )
    .query(notBuilt),

  courseTop: courseProcedure("league", "read", "engagement.groupBoards")
    .output(
      z.object({
        rows: z.array(rankRowSchema).max(10),
        me: rankRowSchema.nullable(),
      }),
    )
    .query(notBuilt),

  /** Unusual weeks for staff to look at. */
  audit: courseProcedure("league", "audit", "engagement.league", "manage")
    .input(z.object({ weekKey: daySchema }))
    .output(
      z.array(
        z.object({
          student: personSchema,
          points: z.number().int(),
          reasons: z.array(
            z.enum(["FAST_ANSWERS", "SAME_ANSWERS", "SUDDEN_JUMP"]),
          ),
        }),
      ),
    )
    .query(notBuilt),
});
