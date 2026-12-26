import { z } from "zod";

import {
  canManageCourse,
  requireCourseManageAccess,
  requireCourseReadAccess,
  requireUser,
} from "../lib/authorization";
import { courseReport, reportStudents } from "../lib/reports/course";
import {
  departmentPeople,
  departmentReport,
  departmentsOf,
  departmentStudents,
} from "../lib/reports/department";
import { mentorGroup } from "../lib/reports/mentor";
import { studentsIn } from "../lib/reports/people";
import { inOrder } from "../lib/reports/shares";
import { studentReport } from "../lib/reports/student";
import { courseIdSchema, usernameSchema } from "../schemas/common";
import { sectionSchema } from "../schemas/course-people";
import {
  courseReportSchema,
  departmentReportSchema,
  departmentSchema,
  departmentStudentSchema,
  departmentStudentsInput,
  departmentStudentsSchema,
  mentorGroupSchema,
  oneStudentSchema,
  reportFileSchema,
  reportStudentsInput,
  reportStudentsSchema,
  studentSortSchema,
} from "../schemas/reports";
import { createTRPCRouter, permissionProcedure } from "../trpc";

/** A whole course for those who run it, the own group for a mentor. */
const staff = permissionProcedure("enrollment", "list")
  .input(
    z.object({ courseId: courseIdSchema, section: sectionSchema.optional() }),
  )
  .use(async ({ ctx, input: { courseId, section }, next }) => {
    const course = await requireCourseReadAccess(ctx, courseId);
    const user = requireUser(ctx);
    const mentorUsername = canManageCourse(user, course)
      ? undefined
      : user.username;
    return next({ ctx: { scope: { courseId, mentorUsername, section } } });
  });

/** Every read of a department asks again which of its courses are theirs. */
const viewer = permissionProcedure("enrollment", "list");

export const reportsRouter = createTRPCRouter({
  /** Those the viewer is the head of. Empty for everybody else. */
  departments: viewer
    .output(z.array(z.string()))
    .query(({ ctx }) => departmentsOf(ctx.db, ctx.session.user)),

  department: viewer
    .input(z.object({ department: departmentSchema }))
    .output(departmentReportSchema)
    .query(({ ctx, input }) =>
      departmentReport(ctx.db, ctx.session.user, input.department),
    ),

  departmentStudents: viewer
    .input(departmentStudentsInput)
    .output(departmentStudentsSchema)
    .query(({ ctx, input }) =>
      departmentStudents(ctx.db, ctx.session.user, input),
    ),

  departmentFile: viewer
    .input(z.object({ department: departmentSchema }))
    .output(z.array(departmentStudentSchema))
    .query(({ ctx, input }) =>
      departmentPeople(ctx.db, ctx.session.user, input.department),
    ),

  course: staff
    .output(courseReportSchema)
    .query(({ ctx }) => courseReport(ctx.db, ctx.scope)),

  students: staff
    .input(reportStudentsInput)
    .output(reportStudentsSchema)
    .query(({ ctx, input }) => reportStudents(ctx.db, ctx.scope, input)),

  /** In the order of the page. */
  file: staff
    .input(z.object({ sort: studentSortSchema.optional() }))
    .output(reportFileSchema)
    .query(async ({ ctx, input }) => {
      const { students } = await studentsIn(ctx.db, ctx.scope, new Date());
      return inOrder(students, input.sort);
    }),

  /** Only for those who run the course: it has the number of the mentor. */
  mentor: permissionProcedure("enrollment", "list")
    .input(z.object({ courseId: courseIdSchema, username: usernameSchema }))
    .output(mentorGroupSchema)
    .query(async ({ ctx, input: { courseId, username } }) => {
      await requireCourseManageAccess(ctx, courseId);
      return mentorGroup(ctx.db, { courseId, mentorUsername: username });
    }),

  student: staff
    .input(z.object({ username: usernameSchema }))
    .output(oneStudentSchema)
    .query(({ ctx, input }) =>
      studentReport(ctx.db, ctx.scope, input.username),
    ),
});
