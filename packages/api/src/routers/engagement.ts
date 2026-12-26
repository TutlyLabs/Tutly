import { z } from "zod";

import { PointEventKind } from "@tutly/db/browser";
import {
  BADGE_IDS,
  levelOf,
  PACES,
  STUDY_BASES,
  WAYS_TO_EARN,
  weekKeyOf,
} from "@tutly/utils/engagement";

import { adjustPoints } from "../lib/engagement/adjust";
import { badgesOf, markBadgesSeen } from "../lib/engagement/badges";
import { comebackPlan } from "../lib/engagement/comeback";
import { pointsHistory } from "../lib/engagement/history";
import { bestWeekOf, pointsOf } from "../lib/engagement/ledger";
import {
  classProcedure,
  courseProcedure,
  memberProcedure,
} from "../lib/engagement/procedures";
import { recordAct } from "../lib/engagement/record-act";
import {
  removeNickname,
  settingsOf,
  updateSettings,
} from "../lib/engagement/settings";
import { choosePace, loadStreak } from "../lib/engagement/streak";
import { classStudyOf } from "../lib/engagement/study";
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

/** `CLASS_OPEN`: mostly a class page that was open. Never call it watched. */
const studyBasisSchema = z.enum(STUDY_BASES);

const studiedDaySchema = weekDaySchema.extend({
  /** What made the day active. */
  because: z.array(z.enum(PointEventKind)),
  study: z.object({
    writtenSec: z.number().int(),
    openSec: z.number().int(),
    /** `null` until the day counts as studied. */
    restsOn: studyBasisSchema.nullable(),
  }),
});

const badgeIdSchema = z.enum(BADGE_IDS);

const settingsSchema = z.object({
  hiddenFromRankings: z.boolean(),
  nickname: z.string().trim().min(2).max(30).nullable(),
});

export const engagementRouter = createTRPCRouter({
  points: memberProcedure("engagement", "read", "engagement.points")
    .output(
      z.object({
        thisWeek: z.number().int(),
        lifetime: z.number().int(),
        /** The week with the most points so far. */
        bestWeek: z
          .object({ weekKey: daySchema, points: z.number().int() })
          .nullable(),
        /** What earns points, and how many at most each time. */
        ways: z.array(
          z.object({
            kind: z.enum(PointEventKind),
            points: z.number().int(),
            /** How many times a day it counts; `null` without a limit. */
            perDay: z.number().int().nullable(),
            /** Without this it only adds to totals and streaks: do not promise it. */
            countsThisWeek: z.boolean(),
          }),
        ),
      }),
    )
    .query(async ({ ctx }) => {
      const { id } = ctx.session.user;
      const [points, bestWeek] = await Promise.all([
        pointsOf(ctx.db, id, weekKeyOf(new Date())),
        bestWeekOf(ctx.db, id),
      ]);
      return { ...points, bestWeek, ways: [...WAYS_TO_EARN] };
    }),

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
            /** For study time only. */
            restsOn: studyBasisSchema.nullable(),
          }),
        ),
        nextCursor: nextCursorSchema,
      }),
    )
    .query(({ ctx, input }) =>
      pointsHistory(ctx.db, ctx.session.user.id, input),
    ),

  streak: memberProcedure("engagement", "read", "engagement.streak")
    .output(
      z.object({
        /** Active days in the current unbroken run. */
        run: z.number().int(),
        /** Weeks of that run with an active day; a free week is not counted. */
        runWeeks: z.number().int(),
        bestRun: z.number().int(),
        pace: paceSchema,
        /** Set when a different pace starts next Monday. */
        nextPace: paceSchema.nullable(),
        hasChosenPace: z.boolean(),
        week: z.object({
          weekKey: daySchema,
          target: z.number().int(),
          activeDays: z.number().int(),
          days: z.array(studiedDaySchema).length(7),
          /** Without a class this week, missing the target costs nothing. */
          hasClasses: z.boolean(),
        }),
        /** Whether a class can make a day count, or all are on YouTube. */
        doClassesCount: z.boolean(),
        /** What `study` needs to make a day active. */
        studyGoal: z.object({
          activeSec: z.number().int(),
          paidDaysPerWeek: z.number().int(),
        }),
      }),
    )
    .query(({ ctx }) => loadStreak(ctx.db, ctx.session.user, new Date())),

  /**
   * Call about once a minute while a class page is visible and in use. The
   * server measures the time and ignores classes whose player reports itself.
   */
  classOpen: classProcedure("engagement", "update", [
    "engagement.points",
    "engagement.streak",
  ])
    .output(okSchema)
    .mutation(({ ctx, input }) => {
      const { classId } = input;
      const userId = ctx.session.user.id;
      recordAct(ctx.db, { type: "class.open", userId, classId });
      return { ok: true as const };
    }),

  /** Progress on one class; `null` when its player measures the time itself. */
  classStudy: classProcedure("engagement", "read", "engagement.points")
    .output(
      z
        .object({
          openSec: z.number().int(),
          writtenSec: z.number().int(),
          neededOpenSec: z.number().int(),
          neededWrittenSec: z.number().int(),
          hasEarned: z.boolean(),
        })
        .nullable(),
    )
    .query(({ ctx, input }) =>
      classStudyOf(ctx.db, ctx.session.user.id, input.classId),
    ),

  setPace: memberProcedure("engagement", "update", "engagement.streak")
    .input(z.object({ pace: paceSchema }))
    .output(z.object({ pace: paceSchema, fromWeek: daySchema }))
    .mutation(({ ctx, input }) =>
      choosePace(ctx.db, ctx.session.user.id, input.pace, new Date()),
    ),

  settings: permissionProcedure("engagement", "read")
    .output(settingsSchema)
    .query(({ ctx }) => settingsOf(ctx.db, ctx.session.user.id)),

  updateSettings: permissionProcedure("engagement", "update")
    .input(settingsSchema.partial())
    .output(settingsSchema)
    .mutation(({ ctx, input }) =>
      updateSettings(ctx.db, ctx.session.user, input),
    ),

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
              kind: z.enum(["RECORDING", "ASSIGNMENT"]),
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
    .query(async ({ ctx }) => {
      const { user } = ctx.session;
      const now = new Date();
      const plan = await comebackPlan(ctx.db, user, ctx.courseIds, now);
      if (!plan) return null;
      const { bestRun } = await loadStreak(ctx.db, user, now);
      return { ...plan, bestRun };
    }),

  /**
   * The wall of the caller. What is earned stays, so this also stores what is
   * new. `isSeen` is false until `markBadgesSeen`, for the moment it appears.
   */
  badges: memberProcedure("engagement", "read", "engagement.badges")
    .output(
      z.object({
        level: z.object({
          level: z.number().int(),
          points: z.number().int(),
          startsAt: z.number().int(),
          nextAt: z.number().int(),
        }),
        /** The latest first. `count` is the step that was reached. */
        earned: z.array(
          z.object({
            id: badgeIdSchema,
            count: z.number().int(),
            at: z.date(),
            course: z.string().nullable(),
            isSeen: z.boolean(),
          }),
        ),
        /** The nearest first. Only what is possible for this student. */
        open: z.array(
          z.object({
            id: badgeIdSchema,
            have: z.number().int(),
            need: z.number().int(),
            course: z.string().nullable(),
          }),
        ),
        surprisesLeft: z.number().int(),
      }),
    )
    .query(async ({ ctx }) => {
      const { user } = ctx.session;
      const now = new Date();
      const [badges, { lifetime }] = await Promise.all([
        badgesOf(ctx.db, user, now),
        pointsOf(ctx.db, user.id, weekKeyOf(now)),
      ]);
      const points = Math.max(0, lifetime);
      return { ...badges, level: { ...levelOf(points), points } };
    }),

  markBadgesSeen: memberProcedure("engagement", "update", "engagement.badges")
    .input(
      z.object({ ids: z.array(badgeIdSchema).min(1).max(BADGE_IDS.length) }),
    )
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await markBadgesSeen(ctx.db, ctx.session.user.id, input.ids);
      return { ok: true as const };
    }),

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
    .mutation(async ({ ctx, input }) => {
      await adjustPoints(ctx.db, { ...input, actorId: ctx.session.user.id });
      return { ok: true as const };
    }),

  /**
   * For staff: replaces a nickname with a neutral one and tells the student.
   * `isRemoved` is false when the student has changed it in the meantime.
   */
  removeNickname: courseProcedure(
    "engagement",
    "adjust",
    "engagement.points",
    "manage",
  )
    .input(z.object({ username: usernameSchema, nickname: z.string().max(30) }))
    .output(z.object({ isRemoved: z.boolean() }))
    .mutation(async ({ ctx, input }) => ({
      isRemoved: await removeNickname(ctx.db, {
        ...input,
        actorId: ctx.session.user.id,
      }),
    })),
});
