import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";
import type { VideoStatus, VideoType } from "@tutly/db/browser";

import type { Teaching } from "../../schemas/home";
import { classNumbers } from "../class-numbers";
import { hasRecording } from "../recording";

type Viewer = Pick<SessionUser, "id" | "username">;

/** Courses the viewer runs or teaches in, without those that have ended. */
export function runningCourses(db: Db, { id, username }: Viewer, now: Date) {
  return db.course.findMany({
    where: {
      AND: [
        {
          OR: [
            { createdById: id },
            { courseAdmins: { some: { id } } },
            { enrolledUsers: { some: { username } } },
          ],
        },
        { OR: [{ endDate: null }, { endDate: { gte: now } }] },
      ],
    },
    select: { id: true, title: true },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
}

interface ClassRow {
  id: string;
  courseId: string;
  title: string;
  heldAt: Date;
  classType: string;
  meetingUrl: string | null;
  videoType: VideoType;
  videoLink: string | null;
  hlsPlaylistUrl: string | null;
  status: VideoStatus;
  hasAttendance: boolean;
  hasAssignment: boolean;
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
    db.$queryRaw<ClassRow[]>`
      select k.id, k."courseId", k.title, k."classType", k."meetingUrl",
        coalesce(k."startTime", k."createdAt") as "heldAt",
        v."videoType", v."videoLink", v."hlsPlaylistUrl", v.status,
        exists (select 1 from "Attendance" r where r."classId" = k.id)
          as "hasAttendance",
        exists (
          select 1 from "Attachment" a
          where a."classId" = k.id and a."attachmentType" = 'ASSIGNMENT'
        ) as "hasAssignment"
      from "Class" k join "Video" v on v.id = k."videoId"
      where k."courseId" = any(${ids}::text[])
      order by "heldAt" desc, k.id desc`,
  ]);
  const numbers = classNumbers([...classes].reverse());
  const studentsOf = new Map(
    counts.map(({ courseId, students }) => [courseId, students]),
  );
  return {
    courses: courses.map((course) => ({
      ...course,
      students: studentsOf.get(course.id) ?? 0,
    })),
    classes: classes
      .filter((row) => row.heldAt <= now)
      .map((row) => ({
        id: row.id,
        courseId: row.courseId,
        number: numbers.get(row.id) ?? null,
        title: row.title,
        heldAt: row.heldAt,
        hasRecording: hasRecording(row, row),
        hasAttendance: row.hasAttendance,
        hasAssignment: row.hasAssignment,
      })),
  };
}
