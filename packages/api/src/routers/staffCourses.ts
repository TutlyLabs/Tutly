import { z } from "zod";

import {
  canManageCourse,
  organizationUserFilter,
  requireCourseManageAccess,
  requireCourseReadAccess,
  requireUser,
} from "../lib/authorization";
import { moveClasses } from "../lib/staff-courses/move";
import {
  addPeople,
  courseMentors,
  giveMentors,
  outsiders,
  removePerson,
} from "../lib/staff-courses/people";
import { staffCoursePage, staffCourses } from "../lib/staff-courses/read";
import { setSection } from "../lib/staff-courses/sections";
import { courseIdSchema, usernameSchema } from "../schemas/common";
import {
  addPeopleInput,
  courseMentorsSchema,
  giveMentorsInput,
  outsidersInput,
  outsidersSchema,
  setSectionInput,
  setSectionSchema,
} from "../schemas/course-people";
import { okSchema } from "../schemas/engagement";
import {
  moveClassesSchema,
  staffCoursePageSchema,
  staffCourseSchema,
} from "../schemas/staff-courses";
import { createTRPCRouter, permissionProcedure } from "../trpc";

/** Mentors and those who run courses, never students. */
const staff = permissionProcedure("enrollment", "list");

/** The people of a course, for those who run it. */
const manager = permissionProcedure("course", "update")
  .input(z.object({ courseId: courseIdSchema }))
  .use(async ({ ctx, input, next }) => {
    await requireCourseManageAccess(ctx, input.courseId);
    return next({
      ctx: { college: organizationUserFilter(requireUser(ctx)) },
    });
  });

export const staffCoursesRouter = createTRPCRouter({
  list: staff
    .output(z.array(staffCourseSchema))
    .query(({ ctx }) => staffCourses(ctx.db, ctx.session.user)),

  page: staff
    .input(z.object({ courseId: courseIdSchema }))
    .output(staffCoursePageSchema)
    .query(async ({ ctx, input: { courseId } }) => {
      const course = await requireCourseReadAccess(ctx, courseId);
      const canManage = canManageCourse(requireUser(ctx), course);
      return staffCoursePage(ctx.db, ctx.session.user, courseId, canManage);
    }),

  /** Says nothing in the course chat and tells nobody. */
  moveClasses: permissionProcedure("class", "update")
    .input(moveClassesSchema)
    .mutation(async ({ ctx, input }) => {
      for (const id of new Set([input.courseId, ...input.alsoIn])) {
        await requireCourseManageAccess(ctx, id);
      }
      return moveClasses(ctx.db, input);
    }),

  /** A finished course stands under "Older". Everybody can still open it. */
  setOver: permissionProcedure("course", "update")
    .input(z.object({ courseId: courseIdSchema, isOver: z.boolean() }))
    .output(okSchema)
    .mutation(async ({ ctx, input: { courseId, isOver } }) => {
      await requireCourseManageAccess(ctx, courseId);
      await ctx.db.course.update({
        where: { id: courseId },
        data: { endDate: isOver ? new Date() : null },
      });
      return { ok: true as const };
    }),

  mentors: manager
    .output(courseMentorsSchema)
    .query(({ ctx, input }) => courseMentors(ctx.db, input.courseId)),

  /** Who could be added. */
  outsiders: manager
    .input(outsidersInput)
    .output(outsidersSchema)
    .query(({ ctx, input }) => outsiders(ctx.db, ctx.college, input)),

  addPeople: manager
    .input(addPeopleInput)
    .mutation(({ ctx, input }) =>
      addPeople(ctx.db, ctx.college, ctx.session.user.id, input),
    ),

  giveMentors: manager
    .input(giveMentorsInput)
    .mutation(({ ctx, input }) => giveMentors(ctx.db, input)),

  setSection: manager
    .input(setSectionInput)
    .output(setSectionSchema)
    .mutation(({ ctx, input }) => setSection(ctx.db, input)),

  removePerson: manager
    .input(z.object({ username: usernameSchema }))
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await removePerson(ctx.db, input);
      return { ok: true as const };
    }),
});
