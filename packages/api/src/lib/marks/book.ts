import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";

import type { MarkBook, OwnMarks, SetMarks } from "../../schemas/marks";
import type { ReportScope } from "../reports/people";
import { PERSON } from "../home/own-course";
import { IS_MARKED } from "../marked";
import { enrolledIn, studentsIn } from "../reports/people";
import { columnsOf, lockBook, requireColumn } from "./columns";

const inOrder = new Intl.Collator("en", { numeric: true }).compare;

/** Hand-ins without a mark, by the username of the student. */
async function waitingIn(db: Db, scope: ReportScope) {
  const rows = await db.$queryRaw<{ username: string; count: number }[]>`
    select e.username, count(*)::int as count
    from "EnrolledUsers" e
    join submission s on s."enrolledUserId" = e.id and s.status = 'SUBMITTED'
    where ${enrolledIn(scope)} and not ${IS_MARKED}
    group by e.username`;
  return new Map(rows.map(({ username, count }) => [username, count]));
}

/** Every student with every mark: typed ones, work in Tutly, attendance. */
export async function markBook(
  db: Db,
  scope: ReportScope,
  canType: boolean,
  now = new Date(),
): Promise<MarkBook> {
  const { courseId } = scope;
  const [columns, { students, assignments }, waiting, typed] =
    await Promise.all([
      columnsOf(db, courseId),
      studentsIn(db, scope, now),
      waitingIn(db, scope),
      db.typedMark.findMany({
        where: { courseId },
        select: { columnId: true, userId: true, score: true },
      }),
    ]);
  const marksOf = new Map<string, MarkBook["students"][number]["marks"]>();
  for (const { userId, columnId, score } of typed) {
    const own = marksOf.get(userId) ?? {};
    marksOf.set(userId, { ...own, [columnId]: { score } });
  }
  return {
    canType,
    columns,
    hasWork: assignments.length > 0,
    hasAttendance: students.some(({ held }) => held > 0),
    students: students
      .map(({ person, average, attended, held }) => ({
        person,
        marks: marksOf.get(person.id) ?? {},
        work: { average, waiting: waiting.get(person.username) ?? 0 },
        attendance: held === 0 ? null : Math.round((attended / held) * 100),
      }))
      .sort((a, b) => inOrder(a.person.username, b.person.username)),
  };
}

/** All of them or none. A mark above the maximum is refused with its name. */
export function setMarks(
  db: Db,
  typedById: string,
  { courseId, columnId, marks }: SetMarks,
) {
  return lockBook(db, courseId, async (tx) => {
    const { outOf } = await requireColumn(tx, courseId, columnId);
    const students = await tx.user.findMany({
      where: {
        username: { in: marks.map(({ username }) => username) },
        role: "STUDENT",
        enrolledUsers: { some: { courseId } },
      },
      select: { id: true, username: true, name: true },
    });
    const studentOf = new Map(students.map((one) => [one.username, one]));
    for (const { username, score } of marks) {
      const student = studentOf.get(username);
      if (!student) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `${username} is not in this course`,
        });
      }
      if (typeof score === "number" && score > outOf) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `${score} is more than ${outOf}, for ${student.name}`,
        });
      }
    }
    // Written one after the other, so the last one counts for somebody twice.
    for (const { username, score } of marks) {
      const userId = studentOf.get(username)!.id;
      const key = { courseId, columnId, userId };
      if (score === undefined) {
        await tx.typedMark.deleteMany({ where: key });
        continue;
      }
      await tx.typedMark.upsert({
        where: { courseId_columnId_userId: key },
        create: { ...key, score, typedById },
        update: { score, typedById },
      });
    }
    return { saved: marks.length };
  });
}

/** Only the own marks, and only from columns that are open. */
export async function ownMarks(
  db: Db,
  courseId: string,
  userId: string,
): Promise<OwnMarks> {
  const [columns, marks] = await Promise.all([
    columnsOf(db, courseId),
    db.typedMark.findMany({
      where: { courseId, userId },
      select: { columnId: true, score: true, typedBy: { select: PERSON } },
    }),
  ]);
  const markOf = new Map(marks.map((mark) => [mark.columnId, mark]));
  return columns.flatMap(({ isOpen, ...column }) => {
    const mark = markOf.get(column.id);
    if (!isOpen || !mark) return [];
    return [{ ...column, score: mark.score, typedBy: mark.typedBy }];
  });
}
