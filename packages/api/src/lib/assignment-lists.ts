import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";
import type { submissionMode } from "@tutly/db/browser";
import { Prisma } from "@tutly/db/client";

import type { PaginationInput } from "../schemas/common";
import { toPage } from "../schemas/common";
import { SELF_REPORTED_TEST_TRIGGER } from "./submission-rules";

const IS_GRADED = Prisma.sql`exists (
  select 1 from "Point" p where p."submissionId" = s.id
)`;

/** A review can be closed without marks, and marks saved without a review. */
export const IS_EVALUATED = Prisma.sql`(${IS_GRADED} or exists (
  select 1 from "SubmissionReview" r
  where r."submissionId" = s.id and r.status in ('REVIEWED', 'AUTO_SCORED')
))`;

/** Students see their own work, mentors their mentees', staff everyone's. */
function visibleTo(user: Pick<SessionUser, "role" | "username">) {
  if (user.role === "STUDENT") {
    return Prisma.sql`e.username = ${user.username}`;
  }
  if (user.role === "MENTOR") {
    return Prisma.sql`e."mentorUsername" = ${user.username}`;
  }
  return Prisma.sql`true`;
}

const RESULT = {
  points: { select: { category: true, score: true, maxScore: true } },
  review: { select: { status: true } },
} satisfies Prisma.submissionSelect;

export const boardFilters = [
  "all",
  "submitted",
  "reviewed",
  "unreviewed",
  "not-submitted",
] as const;
type BoardFilter = (typeof boardFilters)[number];

const BOARD_FILTER: Record<BoardFilter, Prisma.Sql> = {
  all: Prisma.sql`true`,
  submitted: Prisma.sql`submissions > 0`,
  reviewed: Prisma.sql`evaluated > 0`,
  unreviewed: Prisma.sql`evaluated < submissions`,
  "not-submitted": Prisma.sql`submissions = 0`,
};

export interface BoardAssignment {
  id: string;
  title: string;
  submissionMode: submissionMode;
  dueDate: Date | null;
  courseId: string;
  classTitle: string | null;
  submissions: number;
  evaluated: number;
  /** The result of each attempt. Only for one student. */
  attempts: Array<Prisma.submissionGetPayload<{ select: typeof RESULT }>>;
}

/**
 * Assignments of the given courses with how much of the work is evaluated.
 * `student` narrows the work to one student.
 */
export async function getAssignmentBoard(
  db: Db,
  user: SessionUser,
  {
    courseIds,
    student = user.role === "STUDENT" ? user.username : undefined,
    filter,
    ...page
  }: PaginationInput & {
    courseIds: Array<string>;
    student?: string;
    filter: BoardFilter;
  },
) {
  if (courseIds.length === 0) {
    return {
      ...toPage<BoardAssignment>([], 0, page),
      modes: [],
      summary: null,
    };
  }
  const visible = student
    ? Prisma.sql`${visibleTo(user)} and e.username = ${student}`
    : visibleTo(user);
  const board = Prisma.sql`
    assignments as (
      select a.id, a.title, a."submissionMode", a."dueDate", a."createdAt",
        c.id as "courseId", c."createdAt" as "courseCreatedAt",
        k.title as "classTitle", k."createdAt" as "classCreatedAt"
      from "Attachment" a
      left join "Class" k on k.id = a."classId"
      join "Course" c on c.id = coalesce(k."courseId", a."courseId")
      where a."attachmentType" = 'ASSIGNMENT'
        and c.id in (${Prisma.join(courseIds)})
    ),
    work as (
      select s."attachmentId", count(*)::int as submissions,
        (count(*) filter (where ${IS_EVALUATED}))::int as evaluated
      from submission s
      join "EnrolledUsers" e on e.id = s."enrolledUserId"
      where s.status = 'SUBMITTED' and ${visible}
        and s."attachmentId" in (select id from assignments)
      group by s."attachmentId"
    ),
    board as (
      select a.*, coalesce(w.submissions, 0) as submissions,
        coalesce(w.evaluated, 0) as evaluated
      from assignments a left join work w on w."attachmentId" = a.id
    ),
    listed as (select * from board where ${BOARD_FILTER[filter]})`;

  const [rows, modes, [summary]] = await Promise.all([
    db.$queryRaw<Array<Omit<BoardAssignment, "attempts">>>`
      with ${board}
      select id, title, "submissionMode", "dueDate", "courseId", "classTitle",
        submissions, evaluated
      from listed
      order by "courseCreatedAt", "courseId", "classCreatedAt" nulls last,
        "createdAt", id
      limit ${page.limit} offset ${(page.page - 1) * page.limit}`,
    db.$queryRaw<Array<{ mode: submissionMode; count: number }>>`
      with ${board}
      select "submissionMode" as mode, count(*)::int as count
      from listed group by 1 order by 2 desc, 1`,
    student
      ? db.$queryRaw<
          Array<{ total: number; submitted: number; reviewed: number }>
        >`
          with ${board}
          select count(*)::int as total,
            (count(*) filter (where submissions > 0))::int as submitted,
            (count(*) filter (where evaluated > 0))::int as reviewed
          from board`
      : [],
  ]);

  const attempts =
    student && rows.length > 0
      ? await db.submission.findMany({
          where: {
            status: "SUBMITTED",
            attachmentId: { in: rows.map(({ id }) => id) },
            enrolledUser: {
              username: student,
              ...(user.role === "MENTOR" && { mentorUsername: user.username }),
            },
          },
          select: { attachmentId: true, ...RESULT },
          orderBy: [{ submissionDate: "asc" }, { id: "asc" }],
        })
      : [];

  const items = rows.map(
    (row): BoardAssignment => ({
      ...row,
      attempts: attempts
        .filter(({ attachmentId }) => attachmentId === row.id)
        .map(({ points, review }) => ({ points, review })),
    }),
  );
  const total = modes.reduce((sum, { count }) => sum + count, 0);
  return { ...toPage(items, total, page), modes, summary: summary ?? null };
}

export const progressFilters = [
  "all",
  "fully",
  "partial",
  "none",
  "pending",
] as const;
export const progressSorts = ["name", "submitted", "evaluated"] as const;

type ProgressFilter = (typeof progressFilters)[number];
type ProgressSort = (typeof progressSorts)[number];

const PROGRESS_SORT: Record<ProgressSort, Prisma.Sql> = {
  name: Prisma.sql`lower(name)`,
  submitted: Prisma.sql`submitted`,
  evaluated: Prisma.sql`evaluated`,
};

function progressFilter(filter: ProgressFilter, totalAssignments: number) {
  switch (filter) {
    case "fully":
      return totalAssignments > 0
        ? Prisma.sql`submitted >= ${totalAssignments}`
        : Prisma.sql`false`;
    case "partial":
      return Prisma.sql`submitted > 0 and submitted < ${totalAssignments}`;
    case "none":
      return Prisma.sql`submitted = 0`;
    case "pending":
      return Prisma.sql`submitted > evaluated`;
    default:
      return Prisma.sql`true`;
  }
}

export interface StudentProgress {
  username: string;
  name: string;
  image: string | null;
  submitted: number;
  evaluated: number;
  testsPassed: number;
  testsFailed: number;
}

/** How many of a course's assignments each student submitted and got graded. */
export async function getStudentProgress(
  db: Db,
  user: SessionUser,
  {
    courseId,
    search,
    filter,
    sort,
    direction,
    ...page
  }: PaginationInput & {
    courseId: string;
    search?: string;
    filter: ProgressFilter;
    sort: ProgressSort;
    direction: "asc" | "desc";
  },
) {
  const totalAssignments = await db.attachment.count({
    where: {
      attachmentType: "ASSIGNMENT",
      OR: [{ courseId }, { class: { courseId } }],
    },
  });
  const enrolled = Prisma.sql`e."courseId" = ${courseId} and ${visibleTo(user)}`;
  const listed = Prisma.sql`
    work as (
      select e.username, s."attachmentId", bool_or(${IS_GRADED}) as graded
      from "EnrolledUsers" e
      join submission s on s."enrolledUserId" = e.id and s.status = 'SUBMITTED'
      where ${enrolled}
      group by e.username, s."attachmentId"
    ),
    counts as (
      select username, count(*)::int as submitted,
        (count(*) filter (where graded))::int as evaluated
      from work group by username
    ),
    listed as (
      select * from (
        select u.username, u.name, u.image,
          coalesce(c.submitted, 0) as submitted,
          coalesce(c.evaluated, 0) as evaluated
        from "User" u left join counts c on c.username = u.username
        where u.role = 'STUDENT'
          and u."organizationId" = ${user.organizationId ?? ""}
          and exists (
            select 1 from "EnrolledUsers" e
            where e.username = u.username and ${enrolled}
          )
          and ${
            search
              ? Prisma.sql`(
                  strpos(lower(u.name), lower(${search})) > 0
                  or strpos(lower(u.username), lower(${search})) > 0
                )`
              : Prisma.sql`true`
          }
      ) progress
      where ${progressFilter(filter, totalAssignments)}
    )`;

  const [students, [counts]] = await Promise.all([
    db.$queryRaw<Array<Omit<StudentProgress, "testsPassed" | "testsFailed">>>`
      with ${listed}
      select * from listed
      order by ${PROGRESS_SORT[sort]} ${
        direction === "asc" ? Prisma.sql`asc` : Prisma.sql`desc`
      }, username
      limit ${page.limit} offset ${(page.page - 1) * page.limit}`,
    db.$queryRaw<
      Array<{ total: number; fullySubmitted: number; noSubmissions: number }>
    >`
      with ${listed}
      select count(*)::int as total,
        (count(*) filter (
          where ${progressFilter("fully", totalAssignments)}
        ))::int as "fullySubmitted",
        (count(*) filter (where submitted = 0))::int as "noSubmissions"
      from listed`,
  ]);

  const tests = students.length
    ? await db.$queryRaw<
        Array<Pick<StudentProgress, "username" | "testsPassed" | "testsFailed">>
      >`
        select e.username,
          (count(distinct s."attachmentId") filter (
            where run.status = 'PASSED'
          ))::int as "testsPassed",
          (count(distinct s."attachmentId") filter (
            where run.status in ('FAILED', 'ERROR')
          ))::int as "testsFailed"
        from "EnrolledUsers" e
        join submission s on s."enrolledUserId" = e.id
          and s.status = 'SUBMITTED'
        join lateral (
          select t.status from "SubmissionTestRun" t
          where t."submissionId" = s.id
            and t.trigger <> ${SELF_REPORTED_TEST_TRIGGER}
          order by t."createdAt" desc limit 1
        ) run on true
        where ${enrolled}
          and e.username in (${Prisma.join(students.map((s) => s.username))})
        group by e.username`
    : [];
  const testsOf = new Map(tests.map((row) => [row.username, row]));

  return {
    ...toPage(
      students.map(
        (student): StudentProgress => ({
          ...student,
          testsPassed: testsOf.get(student.username)?.testsPassed ?? 0,
          testsFailed: testsOf.get(student.username)?.testsFailed ?? 0,
        }),
      ),
      counts?.total ?? 0,
      page,
    ),
    totalAssignments,
    fullySubmitted: counts?.fullySubmitted ?? 0,
    noSubmissions: counts?.noSubmissions ?? 0,
  };
}

/** Enrolled students without a submitted attempt at the assignment. */
export async function getMissingStudents(
  db: Db,
  user: SessionUser,
  {
    assignmentId,
    courseId,
    mentorUsername,
    search,
    ...page
  }: PaginationInput & {
    assignmentId: string;
    courseId: string;
    mentorUsername?: string;
    search?: string;
  },
) {
  const missing = Prisma.sql`
    missing as (
      select distinct on (e.username) e.username, e."mentorUsername"
      from "EnrolledUsers" e
      join "User" u on u.username = e.username and u.role = 'STUDENT'
        and u."organizationId" = ${user.organizationId ?? ""}
      where e."courseId" = ${courseId} and ${visibleTo(user)}
        and ${mentorUsername ? Prisma.sql`e."mentorUsername" = ${mentorUsername}` : Prisma.sql`true`}
        and ${search ? Prisma.sql`strpos(lower(e.username), lower(${search})) > 0` : Prisma.sql`true`}
        and not exists (
          select 1 from submission s
          join "EnrolledUsers" own on own.id = s."enrolledUserId"
          where s."attachmentId" = ${assignmentId} and s.status = 'SUBMITTED'
            and own.username = e.username
        )
      order by e.username, e."createdAt", e.id
    )`;
  const [items, [count]] = await Promise.all([
    db.$queryRaw<Array<{ username: string; mentorUsername: string | null }>>`
      with ${missing}
      select * from missing order by username
      limit ${page.limit} offset ${(page.page - 1) * page.limit}`,
    db.$queryRaw<Array<{ total: number }>>`
      with ${missing} select count(*)::int as total from missing`,
  ]);
  return toPage(items, count?.total ?? 0, page);
}

export const reviewSorts = [
  "username",
  "submissionDate",
  "points",
  "submissionIndex",
  "submissionCount",
] as const;
type ReviewSort = (typeof reviewSorts)[number];

const REVIEW_SORT: Record<ReviewSort, Prisma.Sql> = {
  username: Prisma.sql`username, "submissionIndex"`,
  submissionDate: Prisma.sql`"submissionDate"`,
  points: Prisma.sql`points desc nulls last, username`,
  submissionIndex: Prisma.sql`"submissionIndex", username`,
  submissionCount: Prisma.sql`"submissionCount", username, "submissionIndex"`,
};

export interface SubmissionToReview {
  id: string;
  username: string;
  name: string;
  submissionIndex: number;
  submissionCount: number;
  points: number | null;
  reviewed: boolean;
}

/** Without `page`, returns the page that holds `submissionId`. */
export async function getSubmissionsToReview(
  db: Db,
  user: SessionUser,
  {
    assignmentId,
    username,
    submissionId,
    sort,
    ...input
  }: {
    assignmentId: string;
    username?: string;
    submissionId?: string;
    sort: ReviewSort;
    page?: number;
    limit: number;
  },
) {
  const listed = Prisma.sql`
    attempts as (
      select s.id, e.username, u.name, s."submissionDate",
        row_number() over (
          partition by s."enrolledUserId" order by s."submissionDate", s.id
        )::int as "submissionIndex",
        count(*) over (partition by s."enrolledUserId")::int as "submissionCount",
        (select sum(p.score) from "Point" p where p."submissionId" = s.id)::int
          as points,
        coalesce(r.status in ('REVIEWED', 'AUTO_SCORED'), false) as reviewed
      from submission s
      join "EnrolledUsers" e on e.id = s."enrolledUserId"
      join "User" u on u.username = e.username
      left join "SubmissionReview" r on r."submissionId" = s.id
      where s."attachmentId" = ${assignmentId} and s.status = 'SUBMITTED'
        and ${visibleTo(user)}
        and ${username ? Prisma.sql`e.username = ${username}` : Prisma.sql`true`}
    ),
    listed as (
      select *, row_number() over (order by ${REVIEW_SORT[sort]}, id)::int as position
      from attempts
    )`;

  const [counts] = await db.$queryRaw<
    Array<{ total: number; unevaluated: number; position: number | null }>
  >`
    with ${listed}
    select count(*)::int as total,
      (count(*) filter (where points is null))::int as unevaluated,
      max(position) filter (where id = ${submissionId ?? ""}) as position
    from listed`;
  const total = counts?.total ?? 0;
  const page = {
    limit: input.limit,
    page: input.page ?? Math.ceil((counts?.position ?? 1) / input.limit),
  };
  const items = await db.$queryRaw<Array<SubmissionToReview>>`
    with ${listed}
    select id, username, name, "submissionIndex", "submissionCount", points, reviewed
    from listed order by position
    limit ${page.limit} offset ${(page.page - 1) * page.limit}`;
  return {
    ...toPage(items, total, page),
    unevaluated: counts?.unevaluated ?? 0,
  };
}
