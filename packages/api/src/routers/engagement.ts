import { z } from "zod";

import { PointEventKind } from "@tutly/db/browser";
import {
  PACES,
  STUDY_BASES,
  WAYS_TO_EARN,
  weekKeyOf,
} from "@tutly/utils/engagement";

import { adjustPoints } from "../lib/engagement/adjust";
import { comebackPlan } from "../lib/engagement/comeback";
import { pointsHistory } from "../lib/engagement/history";
import { pointsOf } from "../lib/engagement/ledger";
import {
  classProcedure,
  courseProcedure,
  memberProcedure,
} from "../lib/engagement/procedures";
import { recordAct } from "../lib/engagement/record-act";
import { settingsOf, updateSettings } from "../lib/engagement/settings";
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
        /** What earns points, and how many at most each time. */
        ways: z.array(
          z.object({
            kind: z.enum(PointEventKind),
            points: z.number().int(),
            /** Without this it only adds to totals and streaks: do not promise it. */
            countsThisWeek: z.boolean(),
          }),
        ),
      }),
    )
    .query(async ({ ctx }) => ({
      ...(await pointsOf(ctx.db, ctx.session.user.id, weekKeyOf(new Date()))),
      ways: [...WAYS_TO_EARN],
    })),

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
        /** What `study` needs to make a day active. */
        studyGoal: z.object({
          activeSec: z.number().int(),
          proofSec: z.number().int(),
          paidDaysPerWeek: z.number().int(),
        }),
      }),
    )
    .query(({ ctx }) => loadStreak(ctx.db, ctx.session.user, new Date())),

  /**
   * Call about once a minute while a class page is visible and in use. The
   * server measures the time and ignores classes whose player reports itself.
   */
  classOpen: classProcedure("engagement", "update", "engagement.points")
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
});
