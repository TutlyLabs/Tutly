import type { Db } from "@tutly/db";

import type {
  CourseReport,
  ReportStudent,
  ReportStudents,
  ReportStudentsInput,
} from "../../schemas/reports";
import type { ReportScope } from "./people";
import { numbersOf } from "../class-numbers";
import { unmarkedBySection } from "../home/people";
import { bySection } from "../staff-courses/sections";
import { averageMark } from "../student-work";
import { enrolledIn, markOf, studentsIn } from "./people";

const AWAY_MS = 14 * 24 * 60 * 60_000;

const share = (part: number, whole: number) =>
  whole === 0 ? null : Math.round((part / whole) * 100);

const sum = <T>(rows: readonly T[], of: (row: T) => number) =>
  rows.reduce((total, row) => total + of(row), 0);

const attendanceOf = (students: readonly ReportStudent[]) =>
  share(
    sum(students, ({ attended }) => attended),
    sum(students, ({ held }) => held),
  );

const handedInBy = (students: readonly ReportStudent[]) =>
  share(
    sum(students, ({ handedIn }) => handedIn),
    sum(students, ({ work }) => work),
  );

/** How a course does, or the own group of a mentor. */
export async function courseReport(
  db: Db,
  scope: ReportScope,
  now = new Date(),
): Promise<CourseReport> {
  const { courseId, mentorUsername, section } = scope;
  const [{ students, assignments, work }, numbers, allPiles, classes] =
    await Promise.all([
      studentsIn(db, scope, now),
      numbersOf(db, courseId),
      unmarkedBySection(db, courseId, now),
      classesIn(db, scope, now),
    ]);
  const piles = allPiles.filter(
    (pile) =>
      (!mentorUsername || pile.mentorUsername === mentorUsername) &&
      (!section || pile.section === section),
  );
  const toMarkIn = (isIn: (pile: (typeof piles)[number]) => boolean) =>
    sum(piles.filter(isIn), ({ toMark }) => toMark);

  const names = new Set(students.map((student) => student.section));
  const isSplit = !section && [...names].some((name) => name !== null);

  const groups = new Map<string, typeof students>();
  for (const student of students) {
    if (!student.mentor) continue;
    const { username } = student.mentor;
    groups.set(username, [...(groups.get(username) ?? []), student]);
  }

  return {
    students: students.length,
    attendance: attendanceOf(students),
    handedIn: handedInBy(students),
    toMark: toMarkIn(() => true),
    classes: classes.map(({ isTaken, present, ...item }) => ({
      ...item,
      number: numbers.get(item.id) ?? null,
      present: isTaken ? share(present, students.length) : null,
    })),
    assignments: assignments
      .map((item) => {
        const rows = work.filter(
          ({ assignmentId }) => assignmentId === item.id,
        );
        const tested = rows.filter((row) => row.allTestsPassed !== null);
        return {
          id: item.id,
          title: item.title,
          classNumber: item.classId
            ? (numbers.get(item.classId) ?? null)
            : null,
          givenAt:
            item.class?.startTime ?? item.class?.createdAt ?? item.createdAt,
          handedIn: rows.length,
          allTestsPassed: share(
            tested.filter((row) => row.allTestsPassed).length,
            tested.length,
          ),
          average: averageMark(rows.flatMap((row) => markOf(row) ?? [])),
        };
      })
      .sort((a, b) => b.givenAt.getTime() - a.givenAt.getTime()),
    sections: (isSplit ? [...names] : [])
      .sort((a, b) => (a === null ? 1 : b === null ? -1 : bySection(a, b)))
      .map((name) => {
        const own = students.filter((student) => student.section === name);
        return {
          name,
          students: own.length,
          attendance: attendanceOf(own),
          handedIn: handedInBy(own),
          toMark: toMarkIn((pile) => pile.section === name),
        };
      }),
    mentors: mentorUsername
      ? null
      : [...groups.values()]
          .map((group) => {
            const { mentor } = group[0]!;
            const counted = group.filter(({ last }) => last.length > 0);
            return {
              person: mentor!,
              students: group.length,
              inLastClass: share(
                counted.filter(({ last }) => last[last.length - 1] === "THERE")
                  .length,
                counted.length,
              ),
              handedIn: handedInBy(group),
              toMark: toMarkIn(
                (pile) => pile.mentorUsername === mentor!.username,
              ),
            };
          })
          .sort((a, b) => a.person.name.localeCompare(b.person.name)),
  };
}

interface ClassRow {
  id: string;
  title: string;
  heldAt: Date;
  isTaken: boolean;
  present: number;
}

const classesIn = (db: Db, scope: ReportScope, now: Date) => db.$queryRaw<
  ClassRow[]
>`
  with students as (
    select distinct e.username from "EnrolledUsers" e
    join "User" u on u.username = e.username and u.role = 'STUDENT'
    where ${enrolledIn(scope)}
  )
  select k.id, k.title, coalesce(k."startTime", k."createdAt") as "heldAt",
    count(r.id) > 0 as "isTaken",
    (count(distinct r.username) filter (
      where r.attended and r.username in (select username from students)
    ))::int as present
  from "Class" k left join "Attendance" r on r."classId" = k.id
  where k."courseId" = ${scope.courseId}
    and coalesce(k."startTime", k."createdAt") <= ${now}
  group by k.id order by "heldAt", k.id`;

/** One page of the table, by name. */
export async function reportStudents(
  db: Db,
  scope: ReportScope,
  { group, mentorUsername, search, page, limit }: ReportStudentsInput,
  now = new Date(),
): Promise<ReportStudents> {
  const everybody = await studentsIn(db, scope, now);
  const words = search.toLowerCase();
  const found = everybody.students.filter(
    ({ person, mentor }) =>
      (!mentorUsername || mentor?.username === mentorUsername) &&
      [person.name, person.username].some((text) =>
        text.toLowerCase().includes(words),
      ),
  );
  const since = now.getTime() - AWAY_MS;
  const groups = {
    ALL: found,
    NO_MENTOR: found.filter(({ mentor }) => mentor === null),
    NEVER_HERE: found.filter(({ lastHere }) => lastHere === null),
    NOT_HERE: found.filter(
      ({ lastHere }) => !lastHere || lastHere.getTime() < since,
    ),
    NOTHING_HANDED_IN: found.filter(
      ({ handedIn, work }) => work > 0 && handedIn === 0,
    ),
  };
  const rows = groups[group].sort(
    (a, b) =>
      a.person.name.localeCompare(b.person.name) ||
      a.person.username.localeCompare(b.person.username),
  );
  return {
    items: rows.slice((page - 1) * limit, page * limit),
    total: rows.length,
    counts: {
      ALL: groups.ALL.length,
      NO_MENTOR: groups.NO_MENTOR.length,
      NEVER_HERE: groups.NEVER_HERE.length,
      NOT_HERE: groups.NOT_HERE.length,
      NOTHING_HANDED_IN: groups.NOTHING_HANDED_IN.length,
    },
  };
}
