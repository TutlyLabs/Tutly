import { z } from "zod";

import { LEAGUE_TIERS } from "@tutly/utils/engagement";

import { isStaff } from "../lib/authorization";
import {
  auditWeek,
  courseTopBoard,
  mentorGroupBoard,
} from "../lib/engagement/boards";
import {
  currentLeague,
  lastResult,
  leagueHistory,
} from "../lib/engagement/league-view";
import { courseProcedure, memberProcedure } from "../lib/engagement/procedures";
import {
  cursorInput,
  daySchema,
  nextCursorSchema,
  okSchema,
  personSchema,
  rankRowSchema,
} from "../schemas/engagement";
import { createTRPCRouter } from "../trpc";

const tierSchema = z.object({
  level: z.number().int(),
  name: z.enum(LEAGUE_TIERS),
});

const leagueRowSchema = rankRowSchema.extend({
  tier: tierSchema,
  /** Places gained since yesterday, negative when lost; `null` when new. */
  movement: z.number().int().nullable(),
});

const boardRowSchema = rankRowSchema.extend({
  /** For staff only: points that rest on classes that were open. */
  classOpenPoints: z.number().int().nullable(),
});

const summarySchema = z.object({
  weekKey: daySchema,
  endsAt: z.date(),
  points: z.number().int(),
  tier: tierSchema,
  /** `null` in the highest tier that is open in this college. */
  nextTier: tierSchema.nullable(),
});

const standingSchema = z.object({
  /** How many places from the top move up; 0 with fewer than ten people. */
  movingUp: z.number().int(),
  me: z.object({
    place: z.number().int(),
    movement: z.number().int().nullable(),
    /** Points to draw level with the next place; `null` in first place. */
    toNextPlace: z.number().int().nullable(),
    /** Points to a place that moves up; 0 when there, `null` when none does. */
    toMoveUp: z.number().int().nullable(),
  }),
  rows: z.array(leagueRowSchema),
});

const resultSchema = z.object({
  weekKey: daySchema,
  tier: tierSchema,
  /** `null` when hidden, or when too few took part. */
  place: z.number().int().nullable(),
  points: z.number().int(),
  groupSize: z.number().int(),
  movedUpTo: tierSchema.nullable(),
});

export const leagueRouter = createTRPCRouter({
  current: memberProcedure("league", "read", "engagement.league")
    .output(
      z.discriminatedUnion("status", [
        summarySchema.extend({
          status: z.enum(["NOT_JOINED", "HIDDEN", "PAUSED"]),
        }),
        /** The college needs more players first: show own points and streak. */
        summarySchema.extend({
          status: z.literal("NOT_OPEN"),
          goodWeeks: z.number().int(),
          neededWeeks: z.number().int(),
          neededPlayers: z.number().int(),
        }),
        summarySchema.extend({
          status: z.literal("TOO_FEW"),
          joined: z.number().int(),
          needed: z.number().int(),
        }),
        summarySchema.extend({
          status: z.literal("JOINED"),
          standing: standingSchema,
        }),
      ]),
    )
    .query(({ ctx }) => currentLeague(ctx.db, ctx.session.user, new Date())),

  /** Last week, once it is closed; `null` for someone who did not take part. */
  lastResult: memberProcedure("league", "read", "engagement.league")
    .output(
      z
        .object({
          result: resultSchema,
          podium: z.array(leagueRowSchema).max(3),
          isSeen: z.boolean(),
        })
        .nullable(),
    )
    .query(({ ctx }) => lastResult(ctx.db, ctx.session.user, new Date())),

  markResultSeen: memberProcedure("engagement", "update", "engagement.league")
    .input(z.object({ weekKey: daySchema }))
    .output(okSchema)
    .mutation(async ({ ctx, input: { weekKey } }) => {
      await ctx.db.leagueMember.updateMany({
        where: { userId: ctx.session.user.id, weekKey, resultSeenAt: null },
        data: { resultSeenAt: new Date() },
      });
      return { ok: true as const };
    }),

  history: memberProcedure("league", "read", "engagement.league")
    .input(cursorInput)
    .output(
      z.object({ items: z.array(resultSchema), nextCursor: nextCursorSchema }),
    )
    .query(({ ctx, input }) =>
      leagueHistory(ctx.db, ctx.session.user, input, new Date()),
    ),

  /**
   * Students see members who earned points in the course this week, mentors see
   * everyone in their own group. `null` without a mentor group.
   */
  mentorGroup: courseProcedure("league", "read", "engagement.groupBoards")
    .output(
      z
        .object({
          /** `TOO_SMALL` hides the rows: only the average is shown. */
          status: z.enum(["READY", "NOT_STARTED", "TOO_SMALL"]),
          weekKey: daySchema,
          endsAt: z.date(),
          mentor: personSchema,
          members: z.number().int(),
          average: z.number(),
          lastWeekAverage: z.number(),
          otherGroups: z.array(
            z.object({ mentor: personSchema, average: z.number() }),
          ),
          rows: z.array(boardRowSchema),
          myPoints: z.number().int(),
          isHidden: z.boolean(),
        })
        .nullable(),
    )
    .query(({ ctx, input }) =>
      mentorGroupBoard(ctx.db, ctx.session.user, input.courseId, new Date()),
    ),

  courseTop: courseProcedure("league", "read", "engagement.groupBoards")
    .output(
      z.object({
        status: z.enum(["READY", "NOT_STARTED", "TOO_FEW"]),
        rows: z.array(boardRowSchema).max(10),
        /** The caller's own place, also when hidden from everyone else. */
        me: boardRowSchema.nullable(),
        myPoints: z.number().int(),
        isHidden: z.boolean(),
      }),
    )
    .query(({ ctx, input }) => {
      const { user } = ctx.session;
      return courseTopBoard(ctx.db, user, input.courseId, isStaff(user));
    }),

  /** Unusual weeks for staff to look at. */
  audit: courseProcedure("league", "audit", "engagement.league", "manage")
    .input(z.object({ weekKey: daySchema }))
    .output(
      z.array(
        z.object({
          student: personSchema.extend({ id: z.string() }),
          points: z.number().int(),
          classOpenPoints: z.number().int(),
          reasons: z.array(z.enum(["SUDDEN_JUMP", "MOSTLY_CLASS_OPEN"])),
        }),
      ),
    )
    .query(({ ctx, input }) =>
      auditWeek(ctx.db, input.courseId, input.weekKey),
    ),
});
