import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";
import type { Prisma } from "@tutly/db/client";
import { classTitle } from "@tutly/utils/titles";

import type { Found } from "../schemas/search";
import { classNumbers } from "./class-numbers";
import { PERSON } from "./home/own-course";

type Viewer = Pick<SessionUser, "id" | "username" | "role">;

const SHOWN = 5;

const coursesOf = (db: Db, { id, username, role }: Viewer) =>
  db.course.findMany({
    where:
      role === "STUDENT"
        ? { isPublished: true, enrolledUsers: { some: { username } } }
        : {
            // Mentors see a course from the day it opens, as in the list.
            ...(role === "MENTOR" && { isPublished: true }),
            OR: [
              { createdById: id },
              { courseAdmins: { some: { id } } },
              { enrolledUsers: { some: { username } } },
              { enrolledUsers: { some: { mentorUsername: username } } },
            ],
          },
    select: { id: true, title: true },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });

interface ClassRow {
  id: string;
  courseId: string;
  title: string;
  heldAt: Date;
}

/** All of them, because a number depends on the classes before it. */
const classesOf = (db: Db, courseIds: string[]) => db.$queryRaw<ClassRow[]>`
  select id, "courseId", title, coalesce("startTime", "createdAt") as "heldAt"
  from "Class" where "courseId" = any(${courseIds}::text[])
  order by "heldAt", id`;

/** Students for those who teach them, a mentor only for those who run it. */
async function peopleOf(
  db: Db,
  { username, role }: Viewer,
  courseIds: string[],
  query: string,
): Promise<Found["people"]> {
  if (role !== "INSTRUCTOR" && role !== "MENTOR") return [];
  const text = { contains: query, mode: "insensitive" } as const;
  const named = { OR: [{ name: text }, { username: text }] };
  const inCourses = { courseId: { in: courseIds } };
  const learns: Prisma.EnrolledUsersWhereInput = {
    ...inCourses,
    ...(role === "MENTOR" && { mentorUsername: username }),
  };
  const found = await db.user.findMany({
    where: {
      AND: [
        named,
        {
          OR: [
            { role: "STUDENT", enrolledUsers: { some: learns } },
            ...(role === "INSTRUCTOR"
              ? [{ assignedMentees: { some: inCourses } }]
              : []),
          ],
        },
      ],
    },
    select: {
      ...PERSON,
      role: true,
      enrolledUsers: {
        where: learns,
        select: { courseId: true },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
    orderBy: [{ name: "asc" }, { username: "asc" }],
    take: SHOWN,
  });
  return found.map(({ role: theirs, enrolledUsers, ...person }) => ({
    person,
    courseId:
      theirs === "STUDENT" ? (enrolledUsers[0]?.courseId ?? null) : null,
  }));
}

/** What the viewer may open and what has this name or number. */
export async function find(
  db: Db,
  viewer: Viewer,
  query: string,
): Promise<Found> {
  const courses = await coursesOf(db, viewer);
  const courseIds = courses.map(({ id }) => id);
  const titleOf = new Map(courses.map(({ id, title }) => [id, title]));
  const [classes, assignments, people] = await Promise.all([
    classesOf(db, courseIds),
    db.attachment.findMany({
      where: {
        attachmentType: "ASSIGNMENT",
        title: { contains: query, mode: "insensitive" },
        OR: [
          { courseId: { in: courseIds } },
          { courseId: null, class: { courseId: { in: courseIds } } },
        ],
      },
      select: {
        id: true,
        title: true,
        courseId: true,
        classId: true,
        class: { select: { courseId: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: SHOWN,
    }),
    peopleOf(db, viewer, courseIds, query),
  ]);

  const words = query.toLowerCase();
  const has = (title: string) => title.toLowerCase().includes(words);
  const asked = /^(?:class|session)?\s*(\d+)$/.exec(words)?.[1];
  const numbers = classNumbers(classes);
  const numberOf = (id: string | null) => numbers.get(id ?? "") ?? null;
  // Those with this number come before a "5" somewhere in a title.
  const isAsked = ({ id }: ClassRow) =>
    asked !== undefined && numberOf(id) === Number(asked);
  return {
    courses: courses.filter(({ title }) => has(title)).slice(0, SHOWN),
    classes: classes
      .filter(
        (row) => isAsked(row) || has(row.title) || has(classTitle(row.title)),
      )
      .reverse()
      .sort((a, b) => Number(isAsked(b)) - Number(isAsked(a)))
      .slice(0, SHOWN)
      .map((row) => ({
        ...row,
        number: numberOf(row.id),
        courseTitle: titleOf.get(row.courseId) ?? "",
      })),
    assignments: assignments.map((item) => ({
      id: item.id,
      title: item.title,
      classNumber: numberOf(item.classId),
      courseTitle:
        titleOf.get(item.courseId ?? item.class?.courseId ?? "") ?? "",
    })),
    people,
  };
}
