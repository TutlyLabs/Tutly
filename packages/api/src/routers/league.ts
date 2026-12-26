import { z } from "zod";

import { LEAGUE_TIERS } from "@tutly/utils/engagement";

import {
  auditWeek,
  courseStanding,
  courseTopBoard,
  mentorGroupBoard,
  ownGroup,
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
  /** Points that rest on classes that were open. */
  classOpenPoints: z.number().int(),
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

  /** The student's own group, this week and last. `null`: nothing to say. */
  ownGroup: courseProcedure("league", "read", "engagement.league")
    .output(z.object({ average: z.number(), lastWeek: z.number() }).nullable())
    .query(({ ctx, input }) =>
      ownGroup(ctx.db, ctx.session.user, input.courseId, new Date()),
    ),

  /** One line about the student, without anybody's name. */
  courseStanding: courseProcedure("league", "read", "engagement.league")
    .output(
      z
        .discriminatedUnion("kind", [
          z.object({ kind: z.literal("NOT_STARTED") }),
          z.object({
            kind: z.literal("UPPER_HALF"),
            place: z.number().int(),
            total: z.number().int(),
            isUpperQuarter: z.boolean(),
          }),
          z.object({
            kind: z.literal("LOWER_HALF"),
            toMiddle: z.number().int(),
          }),
        ])
        .nullable(),
    )
    .query(({ ctx, input }) =>
      courseStanding(ctx.db, ctx.session.user, input.courseId),
    ),

  /** For a mentor: everyone in their group. `null` without one. */
  mentorGroup: courseProcedure("league", "read", "engagement.league")
    .output(
      z
        .object({
          average: z.number(),
          lastWeek: z.number(),
          rows: z.array(boardRowSchema),
        })
        .nullable(),
    )
    .query(({ ctx, input }) =>
      mentorGroupBoard(ctx.db, ctx.session.user, input.courseId, new Date()),
    ),

  /** For the staff of a course. Students only learn where they are. */
  courseTop: courseProcedure("league", "read", "engagement.league", "manage")
    .output(z.array(boardRowSchema).max(10))
    .query(({ ctx, input }) =>
      courseTopBoard(ctx.db, ctx.session.user, input.courseId),
    ),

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
