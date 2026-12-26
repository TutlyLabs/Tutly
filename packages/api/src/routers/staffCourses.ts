import { z } from "zod";

import { recogniseLink } from "@tutly/utils/video-link";

import {
  canManageCourse,
  organizationUserFilter,
  requireClassReadAccess,
  requireCourseManageAccess,
  requireCourseReadAccess,
  requireRight,
  requireUser,
} from "../lib/authorization";
import { classResults } from "../lib/staff-courses/class-results";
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
import {
  classIdSchema,
  courseIdSchema,
  usernameSchema,
} from "../schemas/common";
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
  classResultsSchema,
  linkedRecordingSchema,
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

  /** The numbers of one class. */
  classResults: staff
    .input(z.object({ classId: classIdSchema }))
    .output(classResultsSchema)
    .query(async ({ ctx, input: { classId } }) => {
      const { courseId } = await requireClassReadAccess(ctx, classId);
      const course = await requireCourseReadAccess(ctx, courseId!);
      const user = requireUser(ctx);
      const results = await classResults(ctx.db, {
        classId,
        courseId: courseId!,
        mentorUsername: user.role === "MENTOR" ? user.username : undefined,
      });
      return { ...results, canManage: canManageCourse(user, course) };
    }),

  /** The latest first. `classPage.lookUpLink` tells who can open one. */
  recordings: permissionProcedure("class", "update")
    .input(z.object({ courseId: courseIdSchema }))
    .output(z.array(linkedRecordingSchema))
    .query(async ({ ctx, input: { courseId } }) => {
      await requireCourseManageAccess(ctx, courseId);
      const classes = await ctx.db.class.findMany({
        where: { courseId, video: { videoLink: { not: null } } },
        select: {
          id: true,
          video: { select: { videoLink: true, videoType: true } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      });
      return classes.flatMap(({ id, video }) => {
        const link = recogniseLink(video.videoLink);
        return (link?.kind === "DRIVE" || link?.kind === "YOUTUBE") &&
          link.kind === video.videoType
          ? [{ classId: id, link: link.url, place: link.kind }]
          : [];
      });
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

  addPeople: manager.input(addPeopleInput).mutation(({ ctx, input }) => {
    requireRight(ctx, "instructors_add_people");
    return addPeople(ctx.db, ctx.college, ctx.session.user.id, input);
  }),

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
