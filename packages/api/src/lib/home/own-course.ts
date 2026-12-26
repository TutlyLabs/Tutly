import type { Db } from "@tutly/db";
import { dayKeyOf, startOfDay } from "@tutly/utils/engagement";

import {
  CLASS_FIELDS,
  orderClasses,
  POINT_FIELDS,
  workStatus,
} from "../student-work";
import { isCheckedForStudents } from "../test-visibility";
import { nextToDo, watchNext } from "./next-up";

export interface Learner {
  id: string;
  username: string;
}

export const PERSON = {
  id: true,
  username: true,
  name: true,
  image: true,
} as const;

/** The student's courses, newest first, each once. */
export async function enrolledCourses(db: Db, username: string, now: Date) {
  const enrolments = await db.enrolledUsers.findMany({
    where: { username, course: { isPublished: true } },
    select: {
      startDate: true,
      endDate: true,
      mentor: { select: PERSON },
      course: {
        select: {
          id: true,
          title: true,
          endDate: true,
          createdBy: { select: PERSON },
        },
      },
    },
    orderBy: [
      { course: { createdAt: "desc" } },
      { courseId: "asc" },
      { startDate: "asc" },
    ],
  });
  const isPast = (date: Date | null) => date !== null && date < now;
  const courses = new Map<string, OwnCourse>();
  // Somebody can be in a course twice, with two mentors.
  for (const { course, mentor, startDate, endDate } of enrolments) {
    if (!course) continue;
    const isOver = isPast(endDate) || isPast(course.endDate);
    const known = courses.get(course.id);
    courses.set(course.id, {
      id: course.id,
      title: course.title,
      teacher: course.createdBy,
      mentor: mentor ?? known?.mentor ?? null,
      joinedAt: known?.joinedAt ?? startDate,
      isOver: isOver && (known?.isOver ?? true),
    });
  }
  return [...courses.values()];
}

interface Person {
  id: string;
  username: string;
  name: string;
  image: string | null;
}

export interface OwnCourse {
  id: string;
  title: string;
  teacher: Person;
  mentor: Person | null;
  joinedAt: Date;
  isOver: boolean;
}

/** The running courses, or all when none is left, and the chosen one. */
export async function chooseCourse(
  db: Db,
  username: string,
  courseId: string | undefined,
  now: Date,
) {
  const all = await enrolledCourses(db, username, now);
  const running = all.filter(({ isOver }) => !isOver);
  const courses = running.length > 0 ? running : all;
  const chosen = courseId ? all.find(({ id }) => id === courseId) : courses[0];
  const isListed = !chosen || courses.includes(chosen);
  return { courses: isListed ? courses : [...courses, chosen], chosen };
}

const ownClasses = async (
  db: Db,
  { id: userId, username }: Learner,
  { id: courseId, joinedAt }: OwnCourse,
  now: Date,
) => {
  const rows = await db.class.findMany({
    where: { courseId },
    select: {
      ...CLASS_FIELDS,
      video: {
        select: {
          ...CLASS_FIELDS.video.select,
          progressEntries: {
            where: { userId },
            select: { completedAt: true, openSec: true, updatedAt: true },
          },
        },
      },
      Attendence: { where: { username }, select: { attended: true } },
      _count: { select: { Attendence: true } },
    },
  });
  const { past } = orderClasses(
    rows.map((row) => ({
      ...row,
      isOpened: row.video.progressEntries.length > 0,
      progress: row.video.progressEntries[0] ?? null,
    })),
    now,
  );
  // The rule of `attendanceHistory`: from the day the student joined, or from
  // the first class with a record when that is earlier.
  const since = Math.min(
    startOfDay(dayKeyOf(joinedAt)).getTime(),
    ...past
      .filter(({ Attendence }) => Attendence.length > 0)
      .map(({ date }) => date.getTime()),
  );
  return past.map(({ Attendence: [own], _count, ...item }) => ({
    ...item,
    attended: own?.attended ?? false,
    counts: _count.Attendence > 0 && item.date.getTime() >= since,
  }));
};

const ownWork = async (db: Db, username: string, courseId: string) => {
  const rows = await db.attachment.findMany({
    where: {
      attachmentType: "ASSIGNMENT",
      OR: [{ courseId }, { courseId: null, class: { courseId } }],
    },
    select: {
      id: true,
      title: true,
      dueDate: true,
      classId: true,
      createdAt: true,
      submissions: {
        where: { enrolledUser: { username } },
        select: {
          id: true,
          status: true,
          submissionDate: true,
          points: { select: POINT_FIELDS },
          review: {
            select: {
              status: true,
              reviewedAt: true,
              reviewer: { select: { name: true } },
            },
          },
        },
      },
    },
  });
  return rows.map((row) => ({ ...row, status: workStatus(row.submissions) }));
};

/** One course as its student sees it, with what comes next. */
export async function readCourse(
  db: Db,
  learner: Learner,
  course: OwnCourse,
  now: Date,
) {
  const [classes, allWork] = await Promise.all([
    ownClasses(db, learner, course, now),
    ownWork(db, learner.username, course.id),
  ]);
  const classOf = new Map(classes.map((item) => [item.id, item]));
  const work = allWork.map((item) => {
    const cls = item.classId ? classOf.get(item.classId) : undefined;
    return {
      ...item,
      classNumber: cls?.number ?? null,
      givenAt: cls?.date ?? item.createdAt,
    };
  });
  const open = work.filter(({ status }) => status.kind === "todo");
  const isNew =
    open.length === work.length &&
    !classes.some(({ isOpened, attended }) => isOpened || attended);
  return {
    classes,
    work,
    openWork: open.length,
    isNew,
    watch: watchNext(classes, isNew, now),
    toDo: nextToDo(open, now),
  };
}

/**
 * Passed and all visible tests of the latest run of each assignment. The counts
 * of a run that is not checked for students can include hidden tests.
 */
export async function latestTests(
  db: Db,
  username: string,
  assignmentIds: string[],
) {
  if (assignmentIds.length === 0) return new Map<string, never>();
  const runs = await db.submissionTestRun.findMany({
    where: {
      assignmentId: { in: assignmentIds },
      submission: { enrolledUser: { username } },
      visibleTotal: { gt: 0 },
    },
    select: {
      assignmentId: true,
      visiblePassed: true,
      visibleTotal: true,
      outputSummary: true,
      errorMessage: true,
    },
    distinct: ["assignmentId"],
    orderBy: [{ assignmentId: "asc" }, { createdAt: "desc" }],
  });
  return new Map(
    runs
      .filter(isCheckedForStudents)
      .map(({ assignmentId, visiblePassed, visibleTotal }) => [
        assignmentId,
        { passed: visiblePassed, total: visibleTotal },
      ]),
  );
}
