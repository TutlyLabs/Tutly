import { TRPCError } from "@trpc/server";

import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";
import type { Prisma } from "@tutly/db/client";

import type {
  Department,
  DepartmentStudent,
  DepartmentStudents,
  DepartmentStudentsInput,
} from "../../schemas/reports";
import { PERSON } from "../home/own-course";
import { unmarkedByCourse } from "../home/people";
import { studentsIn } from "./people";
import {
  attendanceOf,
  byName,
  handedInBy,
  isAway,
  isCalled,
  sum,
} from "./shares";

type Viewer = Pick<SessionUser, "id" | "role" | "organizationId">;

/** In percent. Many colleges ask for so much before an exam. */
const ENOUGH = 75;

/**
 * Who is an admin of the courses of a department is its head. An admin of the
 * college sees all of them.
 */
function runningCourses({ id, role, organizationId }: Viewer, now: Date) {
  const isCollegeAdmin = role === "ADMIN" && !!organizationId;
  return {
    department: { not: null },
    OR: [{ endDate: null }, { endDate: { gte: now } }],
    ...(isCollegeAdmin
      ? { createdBy: { organizationId } }
      : { courseAdmins: { some: { id } } }),
  } satisfies Prisma.CourseWhereInput;
}

/** With a single course there is nothing to put together. */
export async function departmentsOf(
  db: Db,
  viewer: Viewer,
  now = new Date(),
): Promise<string[]> {
  const groups = await db.course.groupBy({
    by: ["department"],
    where: runningCourses(viewer, now),
    _count: { _all: true },
    orderBy: { department: "asc" },
  });
  return groups.flatMap(({ department, _count }) =>
    department && _count._all > 1 ? [department] : [],
  );
}

async function coursesOf(
  db: Db,
  viewer: Viewer,
  department: string,
  now: Date,
) {
  const courses = await db.course.findMany({
    where: { ...runningCourses(viewer, now), department },
    select: {
      id: true,
      title: true,
      image: true,
      semester: true,
      createdBy: { select: PERSON },
    },
    orderBy: [
      { semester: { sort: "asc", nulls: "last" } },
      { title: "asc" },
      { id: "asc" },
    ],
  });
  if (courses.length === 0) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Department not found" });
  }
  const read = [];
  // One after another: each course already asks several things at once.
  for (const { createdBy, ...course } of courses) {
    const { students } = await studentsIn(db, { courseId: course.id }, now);
    read.push({ ...course, teacher: createdBy, students });
  }
  return read;
}

export async function departmentReport(
  db: Db,
  viewer: Viewer,
  department: string,
  now = new Date(),
): Promise<Department> {
  const courses = await coursesOf(db, viewer, department, now);
  const piles = await unmarkedByCourse(
    db,
    courses.map(({ id }) => id),
    now,
  );
  const toMarkOf = new Map(
    piles.map(({ courseId, toMark }) => [courseId, toMark]),
  );
  const seats = courses.flatMap(({ students }) => students);
  const countOf = (students: typeof seats) =>
    new Set(students.map(({ person }) => person.id)).size;
  const semesters = [...new Set(courses.map(({ semester }) => semester))];
  return {
    students: countOf(seats),
    attendance: attendanceOf(seats),
    handedIn: handedInBy(seats),
    toMark: sum(piles, ({ toMark }) => toMark),
    semesters: semesters.map((semester) => {
      const own = courses.filter((course) => course.semester === semester);
      return {
        semester,
        students: countOf(own.flatMap(({ students }) => students)),
        courses: own.map(({ id, title, image, teacher, students }) => ({
          id,
          title,
          image,
          teacher,
          students: students.length,
          attendance: attendanceOf(students),
          handedIn: handedInBy(students),
          toMark: toMarkOf.get(id) ?? 0,
        })),
      };
    }),
  };
}

/** Every student once, over all courses. */
export async function departmentPeople(
  db: Db,
  viewer: Viewer,
  department: string,
  now = new Date(),
): Promise<DepartmentStudent[]> {
  const courses = await coursesOf(db, viewer, department, now);
  const people = new Map<string, DepartmentStudent>();
  for (const { id: courseId, semester, students } of courses) {
    for (const { person, section, attended, held, lastHere } of students) {
      const known = people.get(person.id);
      // The latest semester is the one they are in now.
      const isNow = !known || (semester ?? 0) > (known.semester ?? 0);
      const latest = [lastHere, known?.lastHere].flatMap(
        (date) => date?.getTime() ?? [],
      );
      people.set(person.id, {
        person,
        ...(isNow
          ? { courseId, semester, section }
          : {
              courseId: known.courseId,
              semester: known.semester,
              section: known.section,
            }),
        attended: attended + (known?.attended ?? 0),
        held: held + (known?.held ?? 0),
        lastHere: latest.length > 0 ? new Date(Math.max(...latest)) : null,
      });
    }
  }
  return [...people.values()].sort(byName);
}

const isLow = ({ attended, held }: DepartmentStudent) =>
  held > 0 && attended * 100 < held * ENOUGH;

export async function departmentStudents(
  db: Db,
  viewer: Viewer,
  { department, group, search, page, limit }: DepartmentStudentsInput,
  now = new Date(),
): Promise<DepartmentStudents> {
  const everybody = await departmentPeople(db, viewer, department, now);
  const found = everybody.filter(isCalled(search));
  const groups = {
    ALL: found,
    NOT_HERE: found.filter((student) => isAway(student, now)),
    LOW: found.filter(isLow),
  };
  const rows = groups[group];
  return {
    items: rows.slice((page - 1) * limit, page * limit),
    total: rows.length,
    counts: {
      ALL: groups.ALL.length,
      NOT_HERE: groups.NOT_HERE.length,
      LOW: groups.LOW.length,
    },
  };
}
