import type { Db } from "@tutly/db";

import type { Need } from "../../schemas/home";
import type { History } from "../attendance-history";
import { attendanceHistory } from "../attendance-history";

/** Missing this many classes in a row is a reason to ask. */
export const MISSED_IN_A_ROW = 3;
/** Up to here somebody has only just started to stay away. */
const JUST_STARTED = 6;
const WEEK_MS = 7 * 24 * 60 * 60_000;

export interface NeedScope {
  courseIds: string[];
  /** Limits the students to those of one mentor. */
  mentorUsername?: string;
}

/**
 * Students who handed something in before, but none of the last three
 * assignments that are at least a week old, and nothing newer either.
 */
export function stoppedHandingIn(db: Db, courseIds: string[], now: Date) {
  const weekAgo = new Date(now.getTime() - WEEK_MS);
  return db.$queryRaw<
    { courseId: string; username: string; lastWork: string }[]
  >`
    with tasks as (
      select a.id, a.title, coalesce(k."courseId", a."courseId") as "courseId",
        coalesce(k."startTime", k."createdAt", a."createdAt") as "givenAt"
      from "Attachment" a left join "Class" k on k.id = a."classId"
      where a."attachmentType" = 'ASSIGNMENT'
        and coalesce(k."courseId", a."courseId") = any(${courseIds}::text[])
    ), bounds as (
      select "courseId",
        (array_agg("givenAt" order by "givenAt" desc))[3] as "since"
      from tasks where "givenAt" <= ${weekAgo} group by "courseId"
    ), handed as (
      select t."courseId", e.username, max(t."givenAt") as "latest",
        (array_agg(t.title order by t."givenAt" desc, t.id))[1] as "lastWork"
      from tasks t
      join submission s on s."attachmentId" = t.id and s.status = 'SUBMITTED'
      join "EnrolledUsers" e on e.id = s."enrolledUserId"
      group by t."courseId", e.username
    )
    select h."courseId", h.username, h."lastWork"
    from handed h join bounds b on b."courseId" = h."courseId"
    where h."latest" < b."since"`;
}

export type StudentHistory = History & { courseId: string };

interface Candidate {
  student: StudentHistory;
  reason: Need["reason"];
  rank: number;
}

/** Missed enough classes to ask, but not gone for long. */
export const hasJustStarted = ({ missedInARow, attended }: History) =>
  missedInARow >= MISSED_IN_A_ROW &&
  missedInARow <= JUST_STARTED &&
  attended > 0;

async function historiesOf(
  db: Db,
  { courseIds, mentorUsername }: NeedScope,
  now: Date,
): Promise<StudentHistory[]> {
  const found = await Promise.all(
    courseIds.map(async (courseId) => {
      const scope = { courseId, mentorUsername, until: now };
      const students = await attendanceHistory(db, scope);
      return students.map((student) => ({ ...student, courseId }));
    }),
  );
  return found.flat();
}

/**
 * Everyone who needs somebody, the most useful first: those who have just
 * started to stay away, those who stopped handing in, those long gone.
 */
export async function studentNeeds(
  db: Db,
  scope: NeedScope,
  now: Date,
): Promise<{ histories: StudentHistory[]; needs: Need[] }> {
  const [histories, stopped] = await Promise.all([
    historiesOf(db, scope, now),
    stoppedHandingIn(db, scope.courseIds, now),
  ]);
  const keyOf = (row: { courseId: string; username: string }) =>
    `${row.courseId} ${row.username}`;
  const lastWorkOf = new Map(stopped.map((row) => [keyOf(row), row.lastWork]));

  const found = histories.flatMap((student): Candidate[] => {
    const { missedInARow: inARow } = student;
    const lastWork = lastWorkOf.get(keyOf(student));
    const isMissing = inARow >= MISSED_IN_A_ROW;
    const missed = { kind: "MISSED", inARow } as const;
    if (hasJustStarted(student)) return [{ student, reason: missed, rank: 0 }];
    if (lastWork !== undefined) {
      const reason = { kind: "STOPPED", lastWork } as const;
      return [{ student, reason, rank: isMissing ? 2 : 1 }];
    }
    return isMissing ? [{ student, reason: missed, rank: 2 }] : [];
  });
  const needs = found
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        a.student.missedInARow - b.student.missedInARow ||
        b.student.attended - a.student.attended,
    )
    .map(
      ({ student: { id, username, name, image, courseId, last }, reason }) => ({
        person: { id, username, name, image },
        courseId,
        reason,
        last,
      }),
    );
  return { histories, needs };
}
