import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { latelyFor } from "../lib/home/lately";
import { groupsOf, presentIn, workToMark } from "../lib/home/mentor";
import { mentorNeeds } from "../lib/home/mentor-needs";
import {
  allQuestions,
  countQuestions,
  openQuestions,
  peopleOf,
} from "../lib/home/people";
import { studentHome, weekOf } from "../lib/home/student-home";
import { runningCourses, teachingOf } from "../lib/home/teaching";
import { courseIdSchema, idSchema } from "../schemas/common";
import {
  allQuestionsSchema,
  chosenCoursesSchema,
  groupsSchema,
  latelySchema,
  mentorNeedsSchema,
  peopleSchema,
  presentSchema,
  questionsSchema,
  studentHomeSchema,
  teachingSchema,
  toMarkSchema,
  weekSchema,
} from "../schemas/home";
import { createTRPCRouter, permissionProcedure } from "../trpc";

/** Those who run courses, and only for the courses they run. */
const teacher = permissionProcedure("class", "update")
  .input(chosenCoursesSchema)
  .use(async ({ ctx, input, next }) => {
    const courses = await runningCourses(ctx.db, ctx.session.user, new Date());
    const chosen = input?.courseIds;
    return next({
      ctx: {
        courseIds: courses
          .map(({ id }) => id)
          .filter((id) => !chosen || chosen.includes(id)),
      },
    });
  });

const student = permissionProcedure("dashboard", "read");

/** The own students of a mentor in one course. */
const mentor = permissionProcedure("attendance", "list")
  .input(z.object({ courseId: courseIdSchema }))
  .use(async ({ ctx, input: { courseId }, next }) => {
    const group = { courseId, mentorUsername: ctx.session.user.username };
    if ((await ctx.db.enrolledUsers.count({ where: group })) === 0) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "You have no students in this course",
      });
    }
    return next({ ctx: { group } });
  });

/** One call per section, so that each can fail or wait alone. */
export const homeRouter = createTRPCRouter({
  /** The courses, and what each class still needs. */
  teaching: permissionProcedure("class", "update")
    .output(teachingSchema)
    .query(({ ctx }) => teachingOf(ctx.db, ctx.session.user)),

  /** Mentors where something is open, and three students to look at. */
  people: teacher
    .output(peopleSchema)
    .query(({ ctx }) => peopleOf(ctx.db, ctx.courseIds)),

  questions: teacher
    .output(questionsSchema)
    .query(({ ctx }) => openQuestions(ctx.db, ctx.courseIds)),

  /** All of them, without `mates` those that nobody has answered. */
  allQuestions: teacher
    .input(
      z.object({
        mates: z.boolean().default(false),
        cursor: idSchema.nullish(),
        limit: z.number().int().min(1).max(100).default(30),
      }),
    )
    .output(allQuestionsSchema)
    .query(({ ctx, input: { mates, limit, cursor } }) =>
      allQuestions(ctx.db, ctx.courseIds, {
        mates,
        limit,
        cursor: cursor ?? undefined,
      }),
    ),

  questionCounts: teacher.query(({ ctx }) =>
    countQuestions(ctx.db, ctx.courseIds),
  ),

  /** One course of a student. Without `courseId`, the newest running one. */
  student: student
    .input(z.object({ courseId: courseIdSchema.optional() }).optional())
    .output(studentHomeSchema)
    .query(({ ctx, input }) =>
      studentHome(ctx.db, ctx.session.user, input?.courseId),
    ),

  /** The last weeks, without what `student` shows, unless all is asked for. */
  lately: student
    .input(z.object({ courseId: courseIdSchema, all: z.boolean().optional() }))
    .output(latelySchema)
    .query(({ ctx, input }) =>
      latelyFor(ctx.db, ctx.session.user, input.courseId, input.all),
    ),

  /** Read from attendance and hand-ins, so it needs no feature. */
  week: student
    .output(weekSchema)
    .query(({ ctx }) => weekOf(ctx.db, ctx.session.user.id)),

  /** The courses in which a mentor has students. */
  groups: permissionProcedure("attendance", "list")
    .output(groupsSchema)
    .query(({ ctx }) => groupsOf(ctx.db, ctx.session.user.username)),

  /** Everyone at once: the tabs and "Show all" need no second call. */
  needs: mentor
    .output(mentorNeedsSchema)
    .query(({ ctx }) => mentorNeeds(ctx.db, ctx.group)),

  toMark: mentor
    .output(toMarkSchema)
    .query(({ ctx }) => workToMark(ctx.db, ctx.group)),

  present: mentor
    .output(presentSchema)
    .query(({ ctx }) => presentIn(ctx.db, ctx.group)),
});
