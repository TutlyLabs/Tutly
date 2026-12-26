import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";

import type { StaffCourse, StaffCoursePage } from "../../schemas/staff-courses";
import { ofTheCollege } from "../seen-courses";
import { taughtClasses } from "../taught-classes";
import { bySection } from "./sections";

type Viewer = Pick<SessionUser, "id" | "username" | "role" | "organizationId">;

interface CourseRow extends StaffCourse {
  createdById: string | null;
}

/** Courses the viewer runs, teaches in or mentors in. */
const coursesOf = async (db: Db, viewer: Viewer) => {
  const { id, username, role } = viewer;
  const isMentor = role === "MENTOR";
  const courses = await db.course.findMany({
    where: {
      ...(isMentor && { isPublished: true }),
      OR: [
        { createdById: id },
        { courseAdmins: { some: { id } } },
        { enrolledUsers: { some: { username } } },
        { enrolledUsers: { some: { mentorUsername: username } } },
        ...ofTheCollege(viewer),
      ],
    },
    select: { id: true },
  });
  return courses.map((course) => course.id);
};

async function rowsOf(
  db: Db,
  courseIds: string[],
  { username, role }: Viewer,
  now: Date,
) {
  const rows = await db.$queryRaw<CourseRow[]>`
  select c.id, c.title, c.image, c."createdById", c."isPublished" as "isOpen",
    coalesce(c."endDate" < ${now}, false) as "isOver",
    (select count(*) from "Class" k where k."courseId" = c.id)::int as classes,
    people.students, people.mentors,
    case when ${role === "MENTOR"} then people.own end as "ownStudents",
    people.sections
  from "Course" c
  cross join lateral (
    select
      (count(distinct e.username) filter (where u.role = 'STUDENT'))::int
        as students,
      (count(distinct e.username) filter (where u.role = 'MENTOR'))::int
        as mentors,
      (count(distinct e.username) filter (
        where u.role = 'STUDENT' and e."mentorUsername" = ${username}
      ))::int as own,
      coalesce(array_agg(distinct e.section) filter (
        where u.role = 'STUDENT' and e.section is not null
          and (${role !== "MENTOR"} or e."mentorUsername" = ${username})
      ), '{}') as sections
    from "EnrolledUsers" e join "User" u on u.username = e.username
    where e."courseId" = c.id
  ) people
  where c.id = any(${courseIds}::text[])
  order by c."createdAt" desc, c.id`;
  return rows.map((row) => ({
    ...row,
    sections: row.sections.sort(bySection),
  }));
}

export async function staffCourses(db: Db, viewer: Viewer, now = new Date()) {
  const ids = await coursesOf(db, viewer);
  return rowsOf(db, ids, viewer, now);
}

/** The viewer's access is checked before. */
export async function staffCoursePage(
  db: Db,
  viewer: Viewer,
  courseId: string,
  canManage: boolean,
  now = new Date(),
): Promise<StaffCoursePage> {
  const [[row], place, classList, assignments, mentorList, present] =
    await Promise.all([
      rowsOf(db, [courseId], viewer, now),
      placeOf(db, courseId),
      taughtClasses(db, [courseId]),
      db.attachment.count({
        where: {
          attachmentType: "ASSIGNMENT",
          OR: [{ courseId }, { courseId: null, class: { courseId } }],
        },
      }),
      mentorsOf(db, courseId),
      canManage ? null : presentOf(db, courseId, viewer.username),
    ]);
  return {
    ...row!,
    ...place,
    canManage,
    canDelete: canManage && row!.createdById === viewer.id,
    assignments,
    mentorList,
    classList: classList.map((item) => ({
      ...item,
      present: item.hasAttendance ? (present?.get(item.id) ?? null) : null,
    })),
  };
}

/** Where the course belongs in the college. */
async function placeOf(db: Db, courseId: string) {
  const { department, semester, createdBy } = await db.course.findUniqueOrThrow(
    {
      where: { id: courseId },
      select: {
        department: true,
        semester: true,
        createdBy: { select: { organizationId: true } },
      },
    },
  );
  const { organizationId } = createdBy;
  const known = organizationId
    ? await db.course.findMany({
        where: { department: { not: null }, createdBy: { organizationId } },
        select: { department: true },
        distinct: ["department"],
        orderBy: { department: "asc" },
      })
    : [];
  return {
    department,
    semester,
    departments: known.flatMap((course) => course.department ?? []),
  };
}

export async function mentorsOf(db: Db, courseId: string) {
  const rows = await db.$queryRaw<
    {
      id: string;
      username: string;
      name: string;
      image: string | null;
      students: number;
    }[]
  >`
    select m.id, m.username, m.name, m.image,
      (
        select count(distinct s.username) from "EnrolledUsers" s
        join "User" u on u.username = s.username and u.role = 'STUDENT'
        where s."courseId" = ${courseId} and s."mentorUsername" = m.username
      )::int as students
    from "User" m
    where m.role = 'MENTOR' and exists (
      select 1 from "EnrolledUsers" e
      where e."courseId" = ${courseId} and e.username = m.username
    )
    order by m.name, m.id`;
  return rows.map(({ students, ...person }) => ({ person, students }));
}

/** How many own students of a mentor were in each class. */
async function presentOf(db: Db, courseId: string, mentorUsername: string) {
  const rows = await db.$queryRaw<{ classId: string; present: number }[]>`
    select k.id as "classId", count(distinct a.username)::int as present
    from "Class" k
    left join "Attendance" a on a."classId" = k.id and a.attended
      and a.username in (
        select username from "EnrolledUsers"
        where "courseId" = ${courseId} and "mentorUsername" = ${mentorUsername}
      )
    where k."courseId" = ${courseId}
    group by k.id`;
  return new Map(rows.map(({ classId, present }) => [classId, present]));
}
