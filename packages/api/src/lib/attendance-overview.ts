import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type {
  AttendanceOverview,
  AttendanceStudents,
  StudentFilter,
} from "../schemas/attendance";
import type { PaginationInput } from "../schemas/common";
import type { History, HistoryScope } from "./attendance-history";
import { toPage } from "../schemas/common";
import { attendanceHistory } from "./attendance-history";

const NO_NAMES = { names: 0, classes: 0, first: [] };

type Viewer = Pick<SessionUser, "id" | "username" | "role">;

function coursesOf(db: Db, { id, username, role }: Viewer) {
  const enrolledUsers = { some: { username } };
  return db.course.findMany({
    where:
      role === "MENTOR"
        ? {
            isPublished: true,
            enrolledUsers: { some: { mentorUsername: username } },
          }
        : {
            OR: [
              { createdById: id },
              { courseAdmins: { some: { id } } },
              { enrolledUsers },
            ],
          },
    select: { id: true, title: true },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
}

interface ClassRow {
  id: string;
  courseId: string;
  number: number;
  title: string;
  heldAt: Date;
  hasTime: boolean;
  recorded: number;
  present: number;
  early: number;
  by: string | null;
  at: string | null;
  presentFrom: number | null;
  open: string[];
}

/** Every class held until now in the courses of the viewer. */
export async function attendanceOverview(
  db: Db,
  viewer: Viewer,
  now = new Date(),
): Promise<AttendanceOverview> {
  const isMentor = viewer.role === "MENTOR";
  const courses = await coursesOf(db, viewer);
  const ids = courses.map((course) => course.id);
  if (ids.length === 0) {
    return { courses: [], openNames: isMentor ? null : NO_NAMES };
  }
  const students = Prisma.sql`
    students as (
      select distinct e."courseId", e.username from "EnrolledUsers" e
      join "User" u on u.username = e.username and u.role = 'STUDENT'
      where e."courseId" = any(${ids}::text[])
        ${
          isMentor
            ? Prisma.sql`and e."mentorUsername" = ${viewer.username}`
            : Prisma.empty
        }
    )`;
  // As a join, this takes over a second while the tables have no statistics.
  const isOwn = isMentor
    ? Prisma.sql`(r.username, h."courseId") in (
        select username, "courseId" from students
      )`
    : Prisma.sql`true`;
  const [counts, classes] = await Promise.all([
    db.$queryRaw<{ courseId: string; students: number }[]>`
      with ${students}
      select "courseId", count(*)::int as students
      from students group by "courseId"`,
    db.$queryRaw<ClassRow[]>`
      with ${students}, held as (
        select k.id, k."courseId", k.title, k."attendanceReport" as report,
          coalesce(k."startTime", k."createdAt") as "heldAt",
          k."classType" = 'LIVE' and k."startTime" is not null as "hasTime"
        from "Class" k where k."courseId" = any(${ids}::text[])
      ), counted as (
        select r."classId", (count(*) filter (where ${isOwn}))::int as recorded,
          (count(*) filter (where r.attended and ${isOwn}))::int as present,
          (count(*) filter (
            where not r.attended and r."attendedDuration" > 0 and ${isOwn}
          ))::int as early
        from held h join "Attendance" r on r."classId" = h.id
        group by r."classId"
      )
      select h.id, h."courseId", h.title, h."heldAt", h."hasTime",
        (row_number() over (
          partition by h."courseId" order by h."heldAt", h.id
        ))::int as number,
        coalesce(c.recorded, 0) as recorded, coalesce(c.present, 0) as present,
        coalesce(c.early, 0) as early, h.report->>'by' as by,
        h.report->>'at' as at, (h.report->>'presentFrom')::int as "presentFrom",
        array(
          select name->>'name'
          from jsonb_array_elements(coalesce(h.report->'open', '[]')) name
        ) as open
      from held h left join counted c on c."classId" = h.id
      where h."heldAt" <= ${now}
      order by h."heldAt" desc, h.id`,
  ]);

  const studentsOf = new Map(
    counts.map(({ courseId, students: count }) => [courseId, count]),
  );
  return {
    courses: courses.map((course) => ({
      ...course,
      students: studentsOf.get(course.id) ?? 0,
      classes: classes
        .filter(({ courseId }) => courseId === course.id)
        .map(({ by, at, presentFrom, open, ...cls }) => ({
          ...cls,
          report:
            by !== null && at !== null && presentFrom !== null
              ? { by, at, presentFrom, openNames: open.length }
              : null,
        })),
    })),
    openNames: isMentor ? null : openNamesIn(classes),
  };
}

/** A name counts once in a course, and the most frequent ones come first. */
function openNamesIn(classes: ClassRow[]) {
  const names = new Map<string, { name: string; classes: number }>();
  for (const { courseId, open } of classes) {
    for (const name of open) {
      const key = `${courseId} ${name.toLowerCase()}`;
      const known = names.get(key);
      names.set(key, {
        name: known?.name ?? name,
        classes: (known?.classes ?? 0) + 1,
      });
    }
  }
  return {
    names: names.size,
    classes: classes.filter(({ open }) => open.length > 0).length,
    first: [...names.values()]
      .sort((a, b) => b.classes - a.classes)
      .slice(0, 2)
      .map(({ name }) => name),
  };
}

const FILTERS: Record<StudentFilter, (student: History) => boolean> = {
  all: () => true,
  missedLast3: ({ missedInARow }) => missedInARow >= 3,
  atLeast75: ({ attended, held }) => held > 0 && attended * 100 >= held * 75,
};

/** Those without a class that counts have no share, so they come last. */
const shareOf = ({ attended, held }: History) =>
  held > 0 ? attended / held : 2;

/** The students of a course, those who were there least often first. */
export async function attendanceStudents(
  db: Db,
  scope: Omit<HistoryScope, "until">,
  input: PaginationInput & { filter: StudentFilter },
  now = new Date(),
): Promise<AttendanceStudents> {
  const students = await attendanceHistory(db, { ...scope, until: now });
  const matching = students
    .filter(FILTERS[input.filter])
    .sort((a, b) => shareOf(a) - shareOf(b) || b.held - a.held);
  const start = (input.page - 1) * input.limit;
  const count = (filter: StudentFilter) =>
    students.filter(FILTERS[filter]).length;
  return {
    ...toPage(
      matching.slice(start, start + input.limit),
      matching.length,
      input,
    ),
    counts: {
      all: students.length,
      missedLast3: count("missedLast3"),
      atLeast75: count("atLeast75"),
    },
  };
}
