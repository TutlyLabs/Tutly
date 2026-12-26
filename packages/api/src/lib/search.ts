import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";
import type { Prisma } from "@tutly/db/client";
import { runsCourses, worksWithStudents } from "@tutly/auth/roles";
import { classTitle } from "@tutly/utils/titles";

import type { Found } from "../schemas/search";
import { classNumbers } from "./class-numbers";
import { PERSON } from "./home/own-course";
import { openWorkOf } from "./open-work";
import { seenBy } from "./seen-courses";

type Viewer = Pick<SessionUser, "id" | "username" | "role" | "organizationId">;

const SHOWN = 5;

const coursesOf = (db: Db, viewer: Viewer) =>
  db.course.findMany({
    where: seenBy(viewer),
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

const WORK = {
  id: true,
  title: true,
  courseId: true,
  classId: true,
  class: { select: { courseId: true } },
} as const;

type Numbers = ReadonlyMap<string, number | null>;
type Titles = ReadonlyMap<string, string>;

const foundClass = (row: ClassRow, numbers: Numbers, titleOf: Titles) => ({
  ...row,
  number: numbers.get(row.id) ?? null,
  courseTitle: titleOf.get(row.courseId) ?? "",
});

const foundWork = (
  item: Prisma.AttachmentGetPayload<{ select: typeof WORK }>,
  numbers: Numbers,
  titleOf: Titles,
) => ({
  id: item.id,
  title: item.title,
  classNumber: numbers.get(item.classId ?? "") ?? null,
  courseTitle: titleOf.get(item.courseId ?? item.class?.courseId ?? "") ?? "",
});

/** Students for those who teach them, a mentor only for those who run it. */
async function peopleOf(
  db: Db,
  { username, role }: Viewer,
  courseIds: string[],
  query: string,
): Promise<Found["people"]> {
  if (!worksWithStudents(role)) return [];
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
            ...(runsCourses(role)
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

const TO_FIND_AGAIN = 3;

/** Before anything is typed: the classes opened last, and what is still open. */
export async function toFindAgain(
  db: Db,
  viewer: Viewer,
  now = new Date(),
): Promise<Pick<Found, "classes" | "assignments">> {
  const courses = await coursesOf(db, viewer);
  const courseIds = courses.map(({ id }) => id);
  const titleOf = new Map(courses.map(({ id, title }) => [id, title]));
  const [classes, opened, open] = await Promise.all([
    classesOf(db, courseIds),
    db.$queryRaw<{ id: string }[]>`
      select k.id from "VideoProgress" p
      join "Class" k on k."videoId" = p."videoId"
      where p."userId" = ${viewer.id} and k."courseId" = any(${courseIds}::text[])
      group by k.id order by max(p."updatedAt") desc, k.id
      limit ${TO_FIND_AGAIN}`,
    viewer.role === "STUDENT"
      ? db.attachment.findMany({
          where: openWorkOf(viewer.username, now),
          select: WORK,
          orderBy: [{ createdAt: "desc" }, { id: "asc" }],
          take: TO_FIND_AGAIN,
        })
      : [],
  ]);
  const numbers = classNumbers(classes);
  const classOf = new Map(classes.map((row) => [row.id, row]));
  return {
    classes: opened.flatMap(({ id }) => {
      const row = classOf.get(id);
      return row ? [foundClass(row, numbers, titleOf)] : [];
    }),
    assignments: open.map((item) => foundWork(item, numbers, titleOf)),
  };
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
      select: WORK,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: SHOWN,
    }),
    peopleOf(db, viewer, courseIds, query),
  ]);

  const words = query.toLowerCase();
  const has = (title: string) => title.toLowerCase().includes(words);
  const asked = /^(?:class|session)?\s*(\d+)$/.exec(words)?.[1];
  const numbers = classNumbers(classes);
  // Those with this number come before a "5" somewhere in a title.
  const isAsked = ({ id }: ClassRow) =>
    asked !== undefined && numbers.get(id) === Number(asked);
  return {
    courses: courses.filter(({ title }) => has(title)).slice(0, SHOWN),
    classes: classes
      .filter(
        (row) => isAsked(row) || has(row.title) || has(classTitle(row.title)),
      )
      .reverse()
      .sort((a, b) => Number(isAsked(b)) - Number(isAsked(a)))
      .slice(0, SHOWN)
      .map((row) => foundClass(row, numbers, titleOf)),
    assignments: assignments.map((item) => foundWork(item, numbers, titleOf)),
    people,
  };
}
