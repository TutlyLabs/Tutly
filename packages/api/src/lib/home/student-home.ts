import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import { dayKeyOf, daysOfWeek, weekKeyOfDay } from "@tutly/utils/engagement";

import type { StudentHome, Week } from "../../schemas/home";
import type { Learner } from "./own-course";
import { usesCode } from "../coding";
import { activeDaysOf } from "../engagement/activity";
import { isCountedVideo } from "../engagement/counted-video";
import { averageMark } from "../student-work";
import { chooseCourse, latestTests, readCourse } from "./own-course";

const NO_COURSE: StudentHome = {
  courses: [],
  course: null,
  teacher: null,
  mentor: null,
  isNew: true,
  usesCode: false,
  classCount: 0,
  watch: [],
  todo: [],
  openWork: 0,
  totals: { handedIn: 0, work: 0, attended: 0, held: 0, average: null },
};

/** Everything about one course on the home of its student. */
export async function studentHome(
  db: Db,
  learner: Learner,
  courseId: string | undefined,
  now = new Date(),
): Promise<StudentHome> {
  const { courses, chosen } = await chooseCourse(
    db,
    learner.username,
    courseId,
    now,
  );
  if (!chosen) {
    if (!courseId) return NO_COURSE;
    throw new TRPCError({ code: "FORBIDDEN", message: "Not in this course" });
  }
  const { classes, work, toDo, ...own } = await readCourse(
    db,
    learner,
    chosen,
    now,
  );
  const [tests, isForCode] = await Promise.all([
    latestTests(
      db,
      learner.username,
      toDo.map(({ id }) => id),
    ),
    usesCode(db, learner, chosen.id),
  ]);
  const held = classes.filter(({ counts }) => counts);
  return {
    courses: courses.map(({ id, title }) => ({ id, title })),
    course: { id: chosen.id, title: chosen.title },
    teacher: chosen.teacher,
    mentor: chosen.mentor,
    isNew: own.isNew,
    usesCode: isForCode,
    classCount: classes.length,
    watch: own.watch.map((item) => ({
      id: item.id,
      number: item.number,
      title: item.title,
      heldAt: item.date,
      tag: item.tag,
      isLive: item.live,
      hasRecording: item.hasVideo,
      countsForDay: item.hasVideo && isCountedVideo(item.videoType),
    })),
    todo: toDo.map((item) => ({
      id: item.id,
      title: item.title,
      classNumber: item.classNumber,
      addedAt: item.createdAt,
      dueDate: item.dueDate,
      hasStarted: item.submissions.length > 0,
      tests: tests.get(item.id) ?? null,
    })),
    openWork: own.openWork,
    totals: {
      handedIn: work.length - own.openWork,
      work: work.length,
      attended: held.filter(({ attended }) => attended).length,
      held: held.length,
      average: averageMark(work.map(({ status }) => status)),
    },
  };
}

/** This week, from Monday, with the days the student did something. */
export async function weekOf(
  db: Db,
  userId: string,
  now = new Date(),
): Promise<Week> {
  const today = dayKeyOf(now);
  const active = await activeDaysOf(db, userId, today);
  const isActive = new Set(active.map(({ day }) => day));
  return daysOfWeek(weekKeyOfDay(today)).map((day) => ({
    day,
    isActive: isActive.has(day),
  }));
}
