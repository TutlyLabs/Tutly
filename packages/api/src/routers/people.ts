import { TRPCError } from "@trpc/server";
import { z } from "zod";

import {
  canManageCourse,
  requireCourseManageAccess,
  requireCourseReadAccess,
  requireUser,
} from "../lib/authorization";
import {
  courseMentors,
  coursePeople,
  setMentors,
  withoutMentor,
} from "../lib/people/course";
import { everybody } from "../lib/people/everybody";
import { courseIdSchema } from "../schemas/common";
import {
  courseMentorsSchema,
  coursePeopleInputSchema,
  coursePeopleSchema,
  everybodyInputSchema,
  everybodySchema,
  setMentorsSchema,
  withoutMentorSchema,
} from "../schemas/people";
import { createTRPCRouter, permissionProcedure } from "../trpc";

const inCourse = z.object({ courseId: courseIdSchema });

export const peopleRouter = createTRPCRouter({
  /** A whole course for those who run it, the own group for a mentor. */
  course: permissionProcedure("enrollment", "list")
    .input(coursePeopleInputSchema)
    .output(coursePeopleSchema)
    .query(async ({ ctx, input: { courseId, ...input } }) => {
      const course = await requireCourseReadAccess(ctx, courseId);
      const user = requireUser(ctx);
      const mentorUsername = canManageCourse(user, course)
        ? undefined
        : user.username;
      return coursePeople(ctx.db, { courseId, mentorUsername }, input);
    }),

  mentors: permissionProcedure("enrollment", "list")
    .input(inCourse)
    .output(courseMentorsSchema)
    .query(async ({ ctx, input: { courseId } }) => {
      await requireCourseManageAccess(ctx, courseId);
      return courseMentors(ctx.db, courseId);
    }),

  withoutMentor: permissionProcedure("enrollment", "list")
    .input(inCourse)
    .output(withoutMentorSchema)
    .query(async ({ ctx, input: { courseId } }) => {
      await requireCourseManageAccess(ctx, courseId);
      return withoutMentor(ctx.db, courseId);
    }),

  setMentors: permissionProcedure("enrollment", "assignMentor")
    .input(setMentorsSchema)
    .mutation(async ({ ctx, input }) => {
      await requireCourseManageAccess(ctx, input.courseId);
      return setMentors(ctx.db, ctx.session.user.organizationId, input);
    }),

  /** Everybody in the college, for those who run it. */
  everybody: permissionProcedure("enrollment", "create")
    .input(everybodyInputSchema)
    .output(everybodySchema)
    .query(async ({ ctx, input }) => {
      const { organizationId } = ctx.session.user;
      if (!organizationId) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Organization not found",
        });
      }
      return everybody(ctx.db, organizationId, input);
    }),
});
