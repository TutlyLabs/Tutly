import { z } from "zod";

import {
  canManageCourse,
  requireCourseReadAccess,
  requireUser,
} from "../lib/authorization";
import { courseReport, reportStudents } from "../lib/reports/course";
import { studentReport } from "../lib/reports/student";
import { courseIdSchema, usernameSchema } from "../schemas/common";
import {
  courseReportSchema,
  oneStudentSchema,
  reportStudentsInput,
  reportStudentsSchema,
} from "../schemas/reports";
import { createTRPCRouter, permissionProcedure } from "../trpc";

/** A whole course for those who run it, the own group for a mentor. */
const staff = permissionProcedure("enrollment", "list")
  .input(z.object({ courseId: courseIdSchema }))
  .use(async ({ ctx, input: { courseId }, next }) => {
    const course = await requireCourseReadAccess(ctx, courseId);
    const user = requireUser(ctx);
    const mentorUsername = canManageCourse(user, course)
      ? undefined
      : user.username;
    return next({ ctx: { scope: { courseId, mentorUsername } } });
  });

export const reportsRouter = createTRPCRouter({
  course: staff
    .output(courseReportSchema)
    .query(({ ctx }) => courseReport(ctx.db, ctx.scope)),

  students: staff
    .input(reportStudentsInput)
    .output(reportStudentsSchema)
    .query(({ ctx, input }) => reportStudents(ctx.db, ctx.scope, input)),

  student: staff
    .input(z.object({ username: usernameSchema }))
    .output(oneStudentSchema)
    .query(({ ctx, input }) =>
      studentReport(ctx.db, ctx.scope, input.username),
    ),
});
