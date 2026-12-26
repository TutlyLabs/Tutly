import { z } from "zod";

import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";

import { difficultySchema } from "../../schemas/exercise";
import { staffCourses } from "../staff-courses/read";
import { HAND_IN } from "./results";
import { draftKey } from "./saved-code";

type Viewer = Pick<SessionUser, "id" | "username" | "role">;

const isStudent = ({ role }: Viewer) => role === "STUDENT";

/** Also courses that are over: what was there to practise stays. */
async function coursesOf(db: Db, viewer: Viewer) {
  if (!isStudent(viewer)) return staffCourses(db, viewer);
  return db.course.findMany({
    where: {
      isPublished: true,
      enrolledUsers: { some: { username: viewer.username } },
    },
    select: { id: true, title: true },
  });
}

export interface PracticeRow {
  id: string;
  title: string;
  courseId: string;
  kind: "PROGRAM" | "FUNCTION" | "SQL";
  difficulty: string | null;
  topics: unknown;
}

/** In the order the teacher wrote them. */
const exercisesIn = (db: Db, courseIds: string[]) =>
  db.$queryRaw<PracticeRow[]>`
    select a.id, a.title, coalesce(a."courseId", k."courseId") as "courseId",
      c.exercise->>'kind' as kind, c.exercise->>'difficulty' as difficulty,
      c.exercise->'topics' as topics
    from "Attachment" a
    join "AssignmentConfig" c on c."assignmentId" = a.id
    left join "Class" k on k.id = a."classId"
    where a."submissionMode" = 'CODE' and a."partOfId" is null
      and coalesce(a."courseId", k."courseId") = any(${courseIds}::text[])
      and c.exercise->'isPractice' = 'true'::jsonb
    order by a."createdAt", a.id`;

export interface OwnRow {
  id: string;
  /** The hand-in that counts. */
  passed: number | null;
  total: number | null;
  handedInAt: Date | null;
}

const ownResults = (db: Db, username: string, ids: string[]) =>
  db.$queryRaw<OwnRow[]>`
    select distinct on (s."attachmentId") s."attachmentId" as id,
      r."visiblePassed" + r."hiddenPassed" as passed,
      r."visibleTotal" + r."hiddenTotal" as total,
      r."createdAt" as "handedInAt"
    from submission s
    join "EnrolledUsers" e on e.id = s."enrolledUserId"
    left join "Point" p on p."submissionId" = s.id and p.category = 'TESTS'
    left join "SubmissionTestRun" r on r.id = p."testRunId"
    where e.username = ${username} and s."attachmentId" = any(${ids}::text[])
    order by s."attachmentId", p.score desc nulls last`;

/** How many students have tried and solved each one. */
const resultsOfAll = (db: Db, ids: string[]) =>
  db.$queryRaw<{ id: string; tried: number; solved: number }[]>`
    select s."attachmentId" as id, count(distinct e.username)::int as tried,
      (count(distinct e.username) filter (where p.score = p."maxScore"))::int
        as solved
    from submission s
    join "EnrolledUsers" e on e.id = s."enrolledUserId"
    join "User" u on u.username = e.username and u.role = 'STUDENT'
    left join "Point" p on p."submissionId" = s.id and p.category = 'TESTS'
    where s."attachmentId" = any(${ids}::text[]) and exists (
      select 1 from "SubmissionTestRun" r
      where r."submissionId" = s.id and r.trigger = ${HAND_IN}
    )
    group by 1`;

const topicsSchema = z.array(z.string()).catch([]);
const levelSchema = difficultySchema.nullable().catch(null);

export async function readPractice(db: Db, viewer: Viewer) {
  const courses = await coursesOf(db, viewer);
  const rows = await exercisesIn(
    db,
    courses.map(({ id }) => id),
  );
  const ids = rows.map(({ id }) => id);
  const [own, drafts, everybody] = await Promise.all([
    isStudent(viewer) ? ownResults(db, viewer.username, ids) : [],
    isStudent(viewer)
      ? db.playgroundDraft.findMany({
          where: { userId: viewer.id, key: { in: ids.map(draftKey) } },
          select: { key: true, updatedAt: true },
        })
      : [],
    isStudent(viewer) ? [] : resultsOfAll(db, ids),
  ]);
  const ownOf = new Map(own.map((row) => [row.id, row]));
  const savedAt = new Map(drafts.map(({ key, updatedAt }) => [key, updatedAt]));
  const allOf = new Map(everybody.map((row) => [row.id, row]));
  const titleOf = new Map(courses.map(({ id, title }) => [id, title]));
  return {
    /** Names of courses only help somebody who has more than one. */
    courses: courses
      .filter(({ id }) => rows.some(({ courseId }) => courseId === id))
      .map(({ id, title }) => ({ id, title })),
    exercises: rows.map(({ topics, difficulty, courseId, ...row }) => {
      const result = ownOf.get(row.id);
      const { passed = null, total = null, handedInAt = null } = result ?? {};
      const all = allOf.get(row.id);
      return {
        ...row,
        course: { id: courseId, title: titleOf.get(courseId) ?? "" },
        topics: topicsSchema.parse(topics),
        difficulty: levelSchema.parse(difficulty),
        passed,
        total,
        isSolved: total !== null && total > 0 && passed === total,
        handedInAt,
        savedAt: savedAt.get(draftKey(row.id)) ?? null,
        /** For staff. */
        tried: all?.tried ?? 0,
        solved: all?.solved ?? 0,
      };
    }),
  };
}
export type Practice = Awaited<ReturnType<typeof readPractice>>;

/** Whether the menu needs a link to it. */
export async function hasPractice(db: Db, viewer: Viewer): Promise<boolean> {
  const mine = isStudent(viewer)
    ? { enrolledUsers: { some: { username: viewer.username } } }
    : {
        OR: [
          { createdById: viewer.id },
          { courseAdmins: { some: { id: viewer.id } } },
          { enrolledUsers: { some: { mentorUsername: viewer.username } } },
        ],
      };
  const found = await db.assignmentConfig.findFirst({
    where: {
      exercise: { path: ["isPractice"], equals: true },
      assignment: {
        submissionMode: "CODE",
        partOfId: null,
        OR: [{ course: mine }, { courseId: null, class: { course: mine } }],
      },
    },
    select: { id: true },
  });
  return found !== null;
}
