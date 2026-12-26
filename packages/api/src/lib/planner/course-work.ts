import type { Db } from "@tutly/db";
import type { DayKey } from "@tutly/utils/engagement";
import {
  addDays,
  dayKeyOf,
  daysBetween,
  POINT_LIMITS,
  startOfDay,
  weekKeyOf,
} from "@tutly/utils/engagement";

import type { CourseWork, CourseWorkItem } from "../../schemas/planner";
import type { Learner } from "../home/own-course";
import { endOf } from "../classroom/stage";
import { activeDaysOf } from "../engagement/activity";
import { chooseCourse, latestTests, readCourse } from "../home/own-course";
import { indiaClock } from "../india-time";
import { ownCourseWork } from "../own-course/today";

/** The weeks one can look back and ahead. */
const WEEKS = 4;
/** An assignment with a date stays this long after it. */
const LATE_DAYS = 14;
/** Without a date, of all courses together. */
const UNDATED = 3;
const UNDATED_CLASSES = 2;
/** An opened class stays this long, to be watched to the end. */
const OPENED_DAYS = 3;
const NEW_DAYS = 7;

type OwnCourse = Awaited<ReturnType<typeof chooseCourse>>["courses"][number];
type Read = Awaited<ReturnType<typeof readCourse>>;
type OwnClass = Read["classes"][number];

interface Period {
  now: Date;
  today: DayKey;
  from: DayKey;
  until: DayKey;
  isBack: boolean;
}

const isWithin = (date: Date, now: Date, days: number) =>
  daysBetween(dayKeyOf(date), dayKeyOf(now)) <= days;

/** Course work that the student has put on a day, "class:<id>". */
async function plannedKeys(db: Db, userId: string): Promise<Set<string>> {
  const rows = await db.todo.findMany({
    where: {
      userId,
      deletedAt: null,
      OR: ["class:", "assignment:"].map((prefix) => ({
        id: { startsWith: prefix },
      })),
    },
    select: { id: true },
  });
  return new Set(rows.map(({ id }) => id));
}

/** Most videos report nothing, so ten minutes with the class open count. */
function watchedAt({ progress, attended, date }: OwnClass): Date | null {
  if (progress?.completedAt) return progress.completedAt;
  if (progress && progress.openSec >= POINT_LIMITS.studyActiveSec)
    return progress.updatedAt;
  return attended ? date : null;
}

/** One class, never a pile of missed ones. `classes` are the newest first. */
function classOfTheDay(
  classes: readonly OwnClass[],
  isNew: boolean,
  { now, isBack }: Period,
): OwnClass | undefined {
  const toWatch = classes.filter(
    (item) => !item.live && item.hasVideo && !watchedAt(item),
  );
  const begun = toWatch.find(
    ({ progress }) =>
      progress && isWithin(progress.updatedAt, now, OPENED_DAYS),
  );
  if (begun) return begun;
  const unseen = toWatch.filter(({ progress }) => !progress);
  if (isNew) return unseen[unseen.length - 1];
  if (!isBack) return unseen[0];
  const last = classes.findIndex((item) => item.progress ?? item.attended);
  const newer = unseen.filter((item) => classes.indexOf(item) < last);
  return newer[newer.length - 1];
}

async function workOfCourse(
  db: Db,
  learner: Learner,
  course: OwnCourse,
  planned: ReadonlySet<string>,
  period: Period,
) {
  const { now, today, from } = period;
  const own = await readCourse(db, learner, course, now);
  const ref = { id: course.id, title: course.title };
  const next = classOfTheDay(own.classes, own.isNew, period);

  const classes = own.classes
    .filter(({ live }) => !live)
    .map(
      (item): CourseWorkItem => ({
        key: `class:${item.id}`,
        kind: "WATCH",
        id: item.id,
        title: item.title,
        classNumber: item.number,
        course: ref,
        isOwn: false,
        heldAt: item.date,
        endsAt: null,
        due: null,
        isNew: !item.progress && isWithin(item.date, now, NEW_DAYS),
        hasStarted: item.progress !== null,
        tests: null,
        doneAt: watchedAt(item),
      }),
    );

  const assignments = own.work.map((item): CourseWorkItem => {
    const handedIn = item.submissions
      .filter(({ status }) => status === "SUBMITTED")
      .map(({ submissionDate }) => submissionDate)
      .sort((a, b) => a.getTime() - b.getTime());
    const clock = item.dueDate && indiaClock(item.dueDate);
    return {
      key: `assignment:${item.id}`,
      kind: "ASSIGNMENT",
      id: item.id,
      title: item.title,
      classNumber: item.classNumber,
      course: ref,
      isOwn: false,
      heldAt: item.givenAt,
      endsAt: null,
      // A due date without a time lasts all day.
      due:
        item.dueDate &&
        dayKeyOf(item.dueDate) + (clock === "23:59" ? "" : `T${clock}`),
      isNew: false,
      hasStarted: item.submissions.length > 0,
      tests: null,
      doneAt: handedIn[0] ?? null,
    };
  });

  const isShown = ({ key, due, doneAt }: CourseWorkItem) => {
    if (planned.has(key)) return true;
    if (doneAt) return dayKeyOf(doneAt) >= from;
    return due !== null && due.slice(0, 10) >= addDays(today, -LATE_DAYS);
  };
  const all = [...classes, ...assignments];
  return {
    isNew: own.isNew,
    shown: all.filter(isShown),
    next: classes.filter(({ id }) => id === next?.id),
    undated: assignments.filter(({ due, doneAt }) => !due && !doneAt),
  };
}

/** Live classes, those of past weeks included. */
async function liveClasses(
  db: Db,
  { username }: Learner,
  courses: readonly OwnCourse[],
  { from, until }: Period,
): Promise<CourseWorkItem[]> {
  const rows = await db.class.findMany({
    where: {
      courseId: { in: courses.map(({ id }) => id) },
      classType: "LIVE",
      startTime: { gte: startOfDay(from), lt: startOfDay(until) },
    },
    select: {
      id: true,
      title: true,
      startTime: true,
      endTime: true,
      course: { select: { id: true, title: true } },
      Attendence: {
        where: { username, attended: true },
        select: { id: true },
      },
    },
    orderBy: [{ startTime: "asc" }, { id: "asc" }],
  });
  return rows.map(({ course, startTime, endTime, Attendence, ...row }) => ({
    ...row,
    key: `live:${row.id}`,
    kind: "LIVE",
    classNumber: null,
    course: course!,
    isOwn: false,
    heldAt: startTime,
    endsAt: endOf({ type: "LIVE", startTime, endTime }),
    due: null,
    isNew: false,
    hasStarted: false,
    tests: null,
    doneAt: Attendence.length > 0 ? startTime : null,
  }));
}

async function holidaysOf(
  db: Db,
  organizationId: string | null,
  courses: readonly OwnCourse[],
  { from, until }: Period,
) {
  const rows = await db.holidays.findMany({
    where: {
      startDate: { lt: startOfDay(until) },
      endDate: { gte: startOfDay(from) },
      OR: [
        { organizationId: null, courseId: null },
        { courseId: { in: courses.map(({ id }) => id) } },
        ...(organizationId ? [{ organizationId, courseId: null }] : []),
      ],
    },
    select: { reason: true, startDate: true, endDate: true },
    orderBy: [{ startDate: "asc" }, { id: "asc" }],
  });
  return rows.map(({ reason, startDate, endDate }) => ({
    name: reason,
    from: dayKeyOf(startDate),
    to: dayKeyOf(endDate),
  }));
}

const newestFirst = (a: CourseWorkItem, b: CourseWorkItem) =>
  (b.heldAt?.getTime() ?? 0) - (a.heldAt?.getTime() ?? 0);

/**
 * What the courses ask of a student, their own ones included. It is read from the courses each time, so
 * it is never out of date, and it is short: a list that is too long is closed.
 */
export async function courseWork(
  db: Db,
  learner: Learner & { organizationId: string | null },
  now = new Date(),
): Promise<CourseWork> {
  const today = dayKeyOf(now);
  const [{ courses: all }, planned, active] = await Promise.all([
    chooseCourse(db, learner.username, undefined, now),
    plannedKeys(db, learner.id),
    activeDaysOf(db, learner.id, today),
  ]);
  const courses = all.filter(({ isOver }) => !isOver);
  const lastDay = active.reduce(
    (last, { day }) => (day > last ? day : last),
    "",
  );
  const period: Period = {
    now,
    today,
    from: addDays(weekKeyOf(now), -7 * WEEKS),
    until: addDays(weekKeyOf(now), 7 * (WEEKS + 1)),
    isBack:
      lastDay !== "" &&
      daysBetween(lastDay, today) > POINT_LIMITS.comebackAfterDays,
  };
  const [live, holidays, personal, own] = await Promise.all([
    liveClasses(db, learner, courses, period),
    holidaysOf(db, learner.organizationId, courses, period),
    ownCourseWork(db, learner.id, planned, period.from, now),
    Promise.all(
      courses.map((course) =>
        workOfCourse(db, learner, course, planned, period),
      ),
    ),
  ]);

  const watch = own.flatMap(({ next }) => next).sort(newestFirst);
  const work = own.flatMap(({ undated }) => undated).sort(newestFirst);
  const items = new Map(
    [
      ...live,
      ...personal,
      ...own.flatMap(({ shown }) => shown),
      ...[...watch.slice(0, UNDATED_CLASSES), ...work].slice(0, UNDATED),
    ].map((item) => [item.key, item]),
  );
  const open = [...items.values()].filter(
    ({ kind, doneAt }) => kind === "ASSIGNMENT" && !doneAt,
  );
  const tests = await latestTests(
    db,
    learner.username,
    open.map(({ id }) => id),
  );
  return {
    items: [...items.values()].map((item) => ({
      ...item,
      tests: item.kind === "ASSIGNMENT" ? (tests.get(item.id) ?? null) : null,
    })),
    holidays,
    mentor: courses.find(({ mentor }) => mentor)?.mentor ?? null,
    isNew: own.every(({ isNew }) => isNew),
    isBack: period.isBack,
  };
}
