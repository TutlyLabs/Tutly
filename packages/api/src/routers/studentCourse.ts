import { z } from "zod";

import { requireCourseReadAccess } from "../lib/authorization";
import {
  averageMark,
  CLASS_FIELDS,
  orderClasses,
  POINT_FIELDS,
  workStatus,
} from "../lib/student-work";
import { createTRPCRouter, permissionProcedure } from "../trpc";

const PERSON = { id: true, name: true, image: true } as const;

export const studentCourseRouter = createTRPCRouter({
  /** A course as one student sees it: classes, own work, people. */
  outline: permissionProcedure("course", "read")
    .input(z.object({ courseId: z.string() }))
    .query(async ({ ctx, input: { courseId } }) => {
      await requireCourseReadAccess(ctx, courseId);
      const { id: userId, username } = ctx.session.user;
      const now = new Date();

      const [course, enrolment, students, classRows, workRows, group] =
        await Promise.all([
          ctx.db.course.findUniqueOrThrow({
            where: { id: courseId },
            select: {
              id: true,
              title: true,
              startDate: true,
              createdBy: { select: PERSON },
            },
          }),
          ctx.db.enrolledUsers.findFirst({
            where: { courseId, username },
            select: { createdAt: true, mentor: { select: PERSON } },
          }),
          ctx.db.enrolledUsers.count({
            where: { courseId, user: { role: "STUDENT" } },
          }),
          ctx.db.class.findMany({
            where: { courseId },
            select: {
              ...CLASS_FIELDS,
              Folder: { select: { id: true, title: true } },
              Attendence: {
                where: { username },
                select: { attended: true, attendedDuration: true },
              },
              _count: { select: { Attendence: true } },
            },
          }),
          ctx.db.attachment.findMany({
            where: {
              attachmentType: "ASSIGNMENT",
              OR: [{ courseId }, { courseId: null, class: { courseId } }],
            },
            select: {
              id: true,
              title: true,
              dueDate: true,
              classId: true,
              maxSubmissions: true,
              submissions: {
                where: { enrolledUser: { username } },
                select: {
                  status: true,
                  points: { select: POINT_FIELDS },
                  review: { select: { status: true } },
                },
              },
            },
            orderBy: { createdAt: "asc" },
          }),
          ctx.db.groupMember.findFirst({
            where: { userId, group: { courseId, type: "COURSE" } },
            select: { groupId: true },
          }),
        ]);

      const work = workRows.map(({ submissions, ...item }) => ({
        ...item,
        status: workStatus(submissions),
      }));
      const { past, coming } = orderClasses(classRows, now);
      const withWork = <T extends (typeof coming)[number]>({
        Folder,
        Attendence: [own],
        _count,
        ...item
      }: T) => ({
        ...item,
        folder: Folder,
        /** Null when nobody took attendance. */
        attended:
          _count.Attendence === 0
            ? null
            : own?.attended
              ? { minutes: own.attendedDuration }
              : (false as const),
        work: work.filter((entry) => entry.classId === item.id),
      });
      const count = (kind: (typeof work)[number]["status"]["kind"]) =>
        work.filter((item) => item.status.kind === kind).length;

      return {
        course: { id: course.id, title: course.title, since: course.startDate },
        joinedAt: enrolment?.createdAt ?? null,
        students,
        teacher: course.createdBy,
        mentor: enrolment?.mentor ?? null,
        chatId: group?.groupId ?? null,
        classes: past.map(withWork),
        /** Not numbered yet: the number is the place among past classes. */
        coming: coming.map((item) => ({ ...withWork(item), number: null })),
        /** Assignments that belong to no class. */
        otherWork: work.filter((item) => !item.classId),
        totals: {
          work: work.length,
          todo: count("todo"),
          waiting: count("waiting"),
          marked: count("marked"),
          average: averageMark(work.map((item) => item.status)),
        },
      };
    }),
});
