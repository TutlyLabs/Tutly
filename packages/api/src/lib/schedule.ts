import type { SessionUser } from "@tutly/auth/session";
import type { Db, Prisma } from "@tutly/db";
import { hasPermission } from "@tutly/auth/access-control";
import { addDays, dayKeyOf, startOfDay } from "@tutly/utils/engagement";

import type { WorkStatus } from "./student-work";
import { canManageCourse, isStaff } from "./authorization";
import { ofTheCollege } from "./seen-courses";
import {
  CLASS_FIELDS,
  orderClasses,
  POINT_FIELDS,
  workStatus,
} from "./student-work";

interface Range {
  from: Date;
  /** Not part of it. */
  to: Date;
}

interface Course {
  id: string;
  title: string;
}

export type ScheduleItem =
  | {
      kind: "class";
      id: string;
      title: string;
      number: number | null;
      course: Course;
      /** When it is held, or when a recorded class was added. */
      start: Date;
      end: Date | null;
      recorded: boolean;
      hasVideo: boolean;
    }
  | {
      kind: "due";
      id: string;
      title: string;
      course: Course;
      start: Date;
      /** Of a student. */
      status: WorkStatus | null;
    }
  | {
      kind: "holiday";
      id: string;
      title: string;
      note: string | null;
      /** The first and the last day. */
      start: Date;
      end: Date;
      courseId: string | null;
      canEdit: boolean;
    };

const ownCourses = (user: SessionUser): Prisma.CourseWhereInput => ({
  OR: [
    { enrolledUsers: { some: { username: user.username } } },
    { createdById: user.id },
    { courseAdmins: { some: { id: user.id } } },
    ...ofTheCollege(user),
  ],
  ...(user.role === "STUDENT" && { isPublished: true }),
});

async function classesOf(db: Db, courses: Map<string, Course>, now: Date) {
  const rows = await db.class.findMany({
    where: { courseId: { in: [...courses.keys()] } },
    select: CLASS_FIELDS,
  });
  const { past, coming } = orderClasses(
    rows.map((row) => ({ ...row, end: row.endTime })),
    now,
  );
  return [...past, ...coming].flatMap(({ courseId, date, ...item }) => {
    const course = courseId && courses.get(courseId);
    if (!course) return [];
    const { id, title, number, recorded, hasVideo } = item;
    const end = !recorded && item.end && item.end > date ? item.end : null;
    return [
      {
        ...{ kind: "class" as const, id, title, number, course },
        ...{ start: date, end, recorded, hasVideo },
      },
    ];
  });
}

async function dueIn(
  db: Db,
  { username, role }: SessionUser,
  courses: Map<string, Course>,
  { from, to }: Range,
) {
  const inCourses = { in: [...courses.keys()] };
  const rows = await db.attachment.findMany({
    where: {
      attachmentType: "ASSIGNMENT",
      dueDate: { gte: from, lt: to },
      OR: [
        { courseId: inCourses },
        { courseId: null, class: { courseId: inCourses } },
      ],
    },
    select: {
      id: true,
      title: true,
      dueDate: true,
      courseId: true,
      class: { select: { courseId: true } },
      submissions: {
        where: { enrolledUser: { username } },
        select: { status: true, points: { select: POINT_FIELDS } },
      },
    },
  });
  return rows.flatMap(({ id, title, dueDate, submissions, ...row }) => {
    const course = courses.get(row.courseId ?? row.class?.courseId ?? "");
    if (!course || !dueDate) return [];
    const status = role === "STUDENT" ? workStatus(submissions) : null;
    return [
      { kind: "due" as const, id, title, course, start: dueDate, status },
    ];
  });
}

async function holidaysIn(
  db: Db,
  user: SessionUser,
  courses: Map<string, Course>,
  { from, to }: Range,
) {
  const { organizationId } = user;
  const rows = await db.holidays.findMany({
    where: {
      startDate: { lt: to },
      // The last day is stored as a moment on that day, often its first.
      endDate: { gte: startOfDay(dayKeyOf(from)) },
      OR: [
        { organizationId: null, courseId: null },
        { courseId: { in: [...courses.keys()] } },
        ...(organizationId
          ? [
              isStaff(user)
                ? { organizationId }
                : { organizationId, courseId: null },
            ]
          : []),
      ],
    },
    ...holidayRows,
  });
  return rows.map((row) => toHoliday(user, row));
}

/** Of the whole college, also those that are over. */
export async function holidaysOfCollege(
  db: Db,
  user: SessionUser,
  organizationId: string,
) {
  const rows = await db.holidays.findMany({
    where: {
      courseId: null,
      OR: [{ organizationId: null }, { organizationId }],
    },
    ...holidayRows,
  });
  return rows.map((row) => toHoliday(user, row));
}

const holidayRows = {
  include: {
    course: {
      select: {
        id: true,
        createdById: true,
        courseAdmins: { select: { id: true } },
      },
    },
  },
  orderBy: [{ startDate: "asc" }, { id: "asc" }],
} satisfies Prisma.HolidaysFindManyArgs;

function toHoliday(
  user: SessionUser,
  { course, ...row }: Prisma.HolidaysGetPayload<typeof holidayRows>,
) {
  const { organizationId, role } = user;
  return {
    kind: "holiday" as const,
    id: row.id,
    title: row.reason,
    note: row.description?.trim() || null,
    start: row.startDate,
    end: row.endDate > row.startDate ? row.endDate : row.startDate,
    courseId: row.courseId,
    canEdit:
      hasPermission(role, { holiday: ["update"] }) &&
      (role === "SUPER_ADMIN" ||
        (course
          ? canManageCourse(user, course)
          : row.organizationId !== null &&
            row.organizationId === organizationId)),
  };
}

/** A holiday lasts to the end of its last day in India. */
const endOf = (item: ScheduleItem) => {
  if (item.kind === "holiday") {
    return startOfDay(addDays(dayKeyOf(item.end), 1));
  }
  return item.kind === "class" ? item.end : null;
};

/** Classes, due dates and holidays that touch the range, the first first. */
export async function scheduleIn(
  db: Db,
  user: SessionUser,
  range: Range,
  now = new Date(),
) {
  const rows = await db.course.findMany({
    where: ownCourses(user),
    select: { id: true, title: true },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
  const courses = new Map(rows.map((course) => [course.id, course]));
  const [classes, due, holidays] = await Promise.all([
    classesOf(db, courses, now),
    dueIn(db, user, courses, range),
    holidaysIn(db, user, courses, range),
  ]);
  const items: ScheduleItem[] = [...holidays, ...classes, ...due];
  return {
    courses: rows,
    canAddHoliday: hasPermission(user.role, { holiday: ["create"] }),
    items: items
      .filter((item) => {
        const end = endOf(item);
        return (
          item.start < range.to &&
          (item.start >= range.from || (end !== null && end > range.from))
        );
      })
      .sort((a, b) => a.start.getTime() - b.start.getTime()),
  };
}
