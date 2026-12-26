import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";

import type { Teaching } from "../../schemas/home";
import { ofTheCollege } from "../seen-courses";
import { taughtClasses } from "../taught-classes";

type Viewer = Pick<SessionUser, "id" | "username" | "role" | "organizationId">;

/** Courses the viewer runs or teaches in, without those that have ended. */
export function runningCourses(db: Db, viewer: Viewer, now: Date) {
  const { id, username } = viewer;
  return db.course.findMany({
    where: {
      AND: [
        {
          OR: [
            { createdById: id },
            { courseAdmins: { some: { id } } },
            { enrolledUsers: { some: { username } } },
            ...ofTheCollege(viewer),
          ],
        },
        { OR: [{ endDate: null }, { endDate: { gte: now } }] },
      ],
    },
    select: { id: true, title: true },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
}

export async function teachingOf(
  db: Db,
  viewer: Viewer,
  now = new Date(),
): Promise<Teaching> {
  const courses = await runningCourses(db, viewer, now);
  const ids = courses.map((course) => course.id);
  if (ids.length === 0) return { courses: [], classes: [] };
  const [counts, classes] = await Promise.all([
    db.$queryRaw<{ courseId: string; students: number }[]>`
      select e."courseId", count(distinct e.username)::int as students
      from "EnrolledUsers" e
      join "User" u on u.username = e.username and u.role = 'STUDENT'
      where e."courseId" = any(${ids}::text[])
      group by e."courseId"`,
    taughtClasses(db, ids),
  ]);
  const studentsOf = new Map(
    counts.map(({ courseId, students }) => [courseId, students]),
  );
  return {
    courses: courses.map((course) => ({
      ...course,
      students: studentsOf.get(course.id) ?? 0,
    })),
    classes: classes.filter(({ heldAt }) => heldAt <= now),
  };
}
