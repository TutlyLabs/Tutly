import { openQuestions, peopleOf } from "../lib/home/people";
import { runningCourses, teachingOf } from "../lib/home/teaching";
import {
  chosenCoursesSchema,
  peopleSchema,
  questionsSchema,
  teachingSchema,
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
});
