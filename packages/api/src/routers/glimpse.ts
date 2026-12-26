import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { runsCourses } from "@tutly/auth/roles";
import { Prisma } from "@tutly/db/client";

import type { TRPCContext } from "../trpc";
import { requireUser } from "../lib/authorization";
import { assignmentsOf, pointsCtes } from "../lib/points";
import { ofTheCollege } from "../lib/seen-courses";
import {
  courseIdSchema,
  paginationSchema,
  toPage,
  usernameSchema,
} from "../schemas/common";
import { createTRPCRouter, protectedProcedure } from "../trpc";

const MAX_PENDING_CLASSES = 8;
const AT_RISK_PREVIEW = 5;

const daysSchema = z.number().int().min(1).max(365).default(7);

const inputSchema = z.object({
  courseId: z.string().optional(),
  staleDays: daysSchema,
  recentDays: daysSchema,
  /** Installed apps read the student lists; new clients page them instead. */
  includeStudents: z.boolean().default(true),
});

const daysAgo = (now: Date, days: number) =>
  new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

async function getCourseScope(ctx: TRPCContext, courseId?: string) {
  const currentUser = requireUser(ctx);

  const isMentor = currentUser.role === "MENTOR";
  const isPrivileged =
    runsCourses(currentUser.role) || currentUser.role === "SUPER_ADMIN";

  if (!isPrivileged && !isMentor) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only instructors and mentors can view the cohort report",
    });
  }

  const orgId = currentUser.organizationId;
  let accessibleIds: string[] = [];

  if (isPrivileged) {
    const ownedCourses = await ctx.db.course.findMany({
      where: {
        OR: [
          { createdById: currentUser.id },
          { courseAdmins: { some: { id: currentUser.id } } },
          ...ofTheCollege(currentUser),
        ],
        ...(orgId ? { createdBy: { organizationId: orgId } } : {}),
      },
      select: { id: true },
    });
    accessibleIds = ownedCourses.map((c) => c.id);
  } else {
    const mentorCourses = await ctx.db.enrolledUsers.findMany({
      where: { mentorUsername: currentUser.username },
      select: { courseId: true },
      distinct: ["courseId"],
    });
    accessibleIds = mentorCourses
      .map((m) => m.courseId)
      .filter((id): id is string => Boolean(id));
  }

  if (courseId && !accessibleIds.includes(courseId)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: isMentor
        ? "You don't mentor anyone in this course"
        : "You don't manage this course",
    });
  }

  return {
    currentUser,
    isMentor,
    courseIds: courseId ? [courseId] : accessibleIds,
  };
}

/**
 * - `work`: submissions per student and course.
 * - `students`: one row per enrolled student with their work. `copy` numbers
 *   repeated enrolments under the same mentor so work is summed once. `risk` is
 *   the one group a student is flagged under, if any.
 */
function cohortCtes(
  courseIds: Array<string>,
  cutoffs: { stale: Date; recent: Date },
  mentorUsername?: string,
) {
  const courses = Prisma.join(courseIds);
  const mentees = mentorUsername
    ? Prisma.sql`and e."mentorUsername" = ${mentorUsername}`
    : Prisma.empty;
  return Prisma.sql`
    ${pointsCtes(Prisma.sql`e."courseId" in (${courses}) ${mentees}`)},
    work as (
      select "courseId", username,
        count(*)::int as submissions,
        (count(*) filter (where marks > 0))::int as evaluated,
        (count(*) filter (where "submissionDate" >= ${cutoffs.recent}))::int as recent,
        max("submissionDate") as "lastSubmission"
      from attempts group by 1, 2
    ), students as (
      select e."courseId", e."mentorUsername", e.username, u.name, u.email,
        u."lastSeen", w.submissions, w.evaluated, w.recent, w."lastSubmission",
        case
          when u."lastSeen" is null then 'neverSignedIn'
          when w.submissions is null then 'neverSubmitted'
          when u."lastSeen" < ${cutoffs.stale} then 'idle'
        end as risk,
        row_number() over (
          partition by e."courseId", e."mentorUsername", e.username order by e.id
        ) as copy
      from "EnrolledUsers" e
      join "User" u on u.username = e.username and u.role = 'STUDENT'
      left join work w on w."courseId" = e."courseId" and w.username = e.username
      where e."courseId" in (${courses}) ${mentees}
    )`;
}

interface FlaggedStudent {
  courseId: string;
  name: string;
  username: string;
  mentor: string | null;
  email: string | null;
  lastSeen: Date | null;
  submitted: boolean;
}

const RISK_GROUPS = ["neverSignedIn", "neverSubmitted", "idle"] as const;
type RiskGroup = (typeof RISK_GROUPS)[number];

interface AtRiskStudent {
  courseId: string;
  mentorUsername: string | null;
  risk: RiskGroup;
  name: string;
  username: string;
  lastSeen: Date | null;
  total: number;
}

const groupByCourse = <T extends { courseId: string | null }>(
  rows: Array<T>,
) => {
  const groups = new Map<string, Array<T>>();
  for (const row of rows) {
    if (!row.courseId) continue;
    const group = groups.get(row.courseId);
    if (group) group.push(row);
    else groups.set(row.courseId, [row]);
  }
  return groups;
};

const sum = <T>(rows: Array<T>, pick: (row: T) => number) =>
  rows.reduce((total, row) => total + pick(row), 0);

export const glimpseRouter = createTRPCRouter({
  getCohortReport: protectedProcedure
    .input(inputSchema)
    .query(async ({ ctx, input }) => {
      const { currentUser, isMentor, courseIds } = await getCourseScope(
        ctx,
        input.courseId,
      );

      const now = new Date();
      const staleCutoff = daysAgo(now, input.staleDays);
      const recentCutoff = daysAgo(now, input.recentDays);

      const report = {
        viewerScope: isMentor ? ("mentor" as const) : ("instructor" as const),
        generatedAt: now.toISOString(),
        staleDays: input.staleDays,
        recentDays: input.recentDays,
        instructor: {
          name: currentUser.name ?? null,
          username: currentUser.username,
          organizationName: currentUser.organization?.name ?? null,
        },
      };
      if (courseIds.length === 0) return { ...report, courses: [] };

      const ids = Prisma.join(courseIds);
      const ctes = cohortCtes(
        courseIds,
        { stale: staleCutoff, recent: recentCutoff },
        isMentor ? currentUser.username : undefined,
      );

      const [
        courses,
        assignments,
        mentorRows,
        assignmentWork,
        classStats,
        pendingClasses,
        mentorCounts,
        atRisk,
        flagged,
      ] = await Promise.all([
        ctx.db.course.findMany({
          where: { id: { in: courseIds } },
          select: { id: true, title: true, isPublished: true },
          orderBy: { createdAt: "desc" },
        }),
        ctx.db.attachment.findMany({
          where: assignmentsOf(courseIds),
          select: {
            id: true,
            title: true,
            courseId: true,
            class: { select: { courseId: true } },
            createdAt: true,
            dueDate: true,
          },
          orderBy: { createdAt: "asc" },
        }),
        ctx.db.$queryRaw<
          Array<{
            courseId: string;
            mentorUsername: string | null;
            mentorName: string | null;
            mentorMobile: string | null;
            mentees: number;
            neverSignedIn: number;
            idle: number;
            neverSubmitted: number;
            recentSubmitters: number;
            totalSubs: number;
            evaluated: number;
            lastSubmission: Date | null;
          }>
        >`
          with ${ctes}, cohorts as (
            select "courseId", "mentorUsername",
              count(*)::int as mentees,
              (count(*) filter (where "lastSeen" is null))::int as "neverSignedIn",
              (count(*) filter (where "lastSeen" < ${staleCutoff}))::int as idle,
              (count(*) filter (where submissions is null))::int as "neverSubmitted",
              (count(*) filter (where recent > 0 and copy = 1))::int as "recentSubmitters",
              coalesce(sum(submissions) filter (where copy = 1), 0)::int as "totalSubs",
              coalesce(sum(evaluated) filter (where copy = 1), 0)::int as evaluated,
              max("lastSubmission") as "lastSubmission"
            from students group by "courseId", "mentorUsername"
          )
          select c.*, m.name as "mentorName", m.mobile as "mentorMobile"
          from cohorts c left join "User" m on m.username = c."mentorUsername"
          order by c.mentees desc, c."mentorUsername"`,
        ctx.db.$queryRaw<
          Array<{
            courseId: string;
            attachmentId: string;
            totalSubs: number;
            evaluated: number;
            submitted: number;
          }>
        >`
          with ${ctes}, seats as (
            select "courseId", username, count(*) as seats
            from students group by 1, 2
          ), per_student as (
            select "courseId", "attachmentId", username,
              count(*) as subs, count(*) filter (where marks > 0) as evaluated
            from attempts group by 1, 2, 3
          )
          select p."courseId", p."attachmentId", sum(p.subs)::int as "totalSubs",
            sum(p.evaluated)::int as evaluated,
            coalesce(sum(s.seats), 0)::int as submitted
          from per_student p
          left join seats s on s."courseId" = p."courseId" and s.username = p.username
          group by p."courseId", p."attachmentId"`,
        ctx.db.$queryRaw<
          Array<{
            courseId: string;
            classesCount: number;
            title: string;
            createdAt: Date;
          }>
        >`
          select distinct on ("courseId") "courseId", title, "createdAt",
            (count(*) over (partition by "courseId"))::int as "classesCount"
          from "Class" where "courseId" in (${ids})
          order by "courseId", "createdAt" desc, id desc`,
        ctx.db.$queryRaw<
          Array<{
            courseId: string;
            id: string;
            title: string;
            createdAt: Date;
            total: number;
          }>
        >`
          select * from (
            select c."courseId", c.id, c.title, c."createdAt",
              (count(*) over (partition by c."courseId"))::int as total,
              row_number() over (
                partition by c."courseId" order by c."createdAt" desc, c.id desc
              ) as position
            from "Class" c
            where c."courseId" in (${ids}) and not exists (
              select 1 from "Attendance" a where a."classId" = c.id
            )
          ) pending
          where position <= ${MAX_PENDING_CLASSES} order by position`,
        ctx.db.$queryRaw<Array<{ courseId: string; mentors: number }>>`
          select e."courseId", count(distinct e.username)::int as mentors
          from "EnrolledUsers" e
          join "User" u on u.username = e.username and u.role = 'MENTOR'
          where e."courseId" in (${ids}) group by e."courseId"`,
        ctx.db.$queryRaw<Array<AtRiskStudent>>`
          with ${ctes}
          select * from (
            select "courseId", "mentorUsername", risk, name, username, "lastSeen",
              (count(*) over (partition by "courseId", "mentorUsername", risk))::int as total,
              row_number() over (
                partition by "courseId", "mentorUsername", risk
                order by "lastSeen" asc nulls first, username
              ) as position
            from students where risk is not null
          ) preview
          where position <= ${AT_RISK_PREVIEW} order by position`,
        input.includeStudents
          ? ctx.db.$queryRaw<Array<FlaggedStudent>>`
              with ${ctes}
              select "courseId", name, username, "mentorUsername" as mentor,
                email, "lastSeen", submissions is not null as submitted
              from students
              where "lastSeen" is null or submissions is null
                or "lastSeen" < ${staleCutoff}
              order by "lastSeen" asc nulls first, username`
          : [],
      ]);

      const assignmentsByCourse = groupByCourse(
        assignments.map((a) => ({
          ...a,
          courseId: a.courseId ?? a.class?.courseId ?? null,
        })),
      );
      const mentorsByCourse = groupByCourse(mentorRows);
      const pendingByCourse = groupByCourse(pendingClasses);
      const flaggedByCourse = groupByCourse(flagged);
      const workByCourse = groupByCourse(assignmentWork);
      const workByAssignment = new Map(
        assignmentWork.map((row) => [row.attachmentId, row]),
      );
      const classesByCourse = new Map(classStats.map((c) => [c.courseId, c]));
      const mentorCountByCourse = new Map(
        mentorCounts.map((row) => [row.courseId, row.mentors]),
      );

      const previewOf = (courseId: string, mentorUsername: string | null) => {
        const group = (risk: RiskGroup) => {
          const rows = atRisk.filter(
            (row) =>
              row.risk === risk &&
              row.courseId === courseId &&
              row.mentorUsername === mentorUsername,
          );
          return {
            total: rows[0]?.total ?? 0,
            items: rows.map(({ name, username, lastSeen }) => ({
              name,
              username,
              lastSeen: lastSeen?.toISOString() ?? null,
            })),
          };
        };
        return {
          neverSignedIn: group("neverSignedIn"),
          neverSubmitted: group("neverSubmitted"),
          idle: group("idle"),
        };
      };

      return {
        ...report,
        courses: courses.map((course) => {
          const cohorts = mentorsByCourse.get(course.id) ?? [];
          const courseAssignments = assignmentsByCourse.get(course.id) ?? [];
          const courseWork = workByCourse.get(course.id) ?? [];
          const pending = pendingByCourse.get(course.id) ?? [];
          const students = flaggedByCourse.get(course.id) ?? [];
          const latestClass = classesByCourse.get(course.id);
          const lastAssignment =
            courseAssignments[courseAssignments.length - 1] ?? null;

          const totalEligible = sum(cohorts, (m) => m.mentees);
          const neverSignedIn = sum(cohorts, (m) => m.neverSignedIn);
          const idle = sum(cohorts, (m) => m.idle);
          const submissions = sum(courseWork, (row) => row.totalSubs);
          const evaluated = sum(courseWork, (row) => row.evaluated);
          const lastSeen = (s: FlaggedStudent) =>
            s.lastSeen ? s.lastSeen.toISOString() : null;

          return {
            id: course.id,
            title: course.title,
            isPublished: course.isPublished,
            classesCount: latestClass?.classesCount ?? 0,
            mentorsCount: isMentor
              ? 1
              : (mentorCountByCourse.get(course.id) ?? 0),
            studentsCount: totalEligible,
            assignmentsCount: courseAssignments.length,
            latestClass: latestClass
              ? {
                  title: latestClass.title,
                  createdAt: latestClass.createdAt.toISOString(),
                }
              : null,
            latestAssignment: lastAssignment
              ? {
                  id: lastAssignment.id,
                  title: lastAssignment.title,
                  createdAt: lastAssignment.createdAt.toISOString(),
                }
              : null,
            totals: {
              submissions,
              evaluated,
              pending: submissions - evaluated,
              studentsWhoSubmitted:
                totalEligible - sum(cohorts, (m) => m.neverSubmitted),
              activeStudents: totalEligible - neverSignedIn - idle,
              idleStudents: idle,
              neverSignedIn,
              classesPendingAttendance: pending[0]?.total ?? 0,
            },
            classesPendingAttendance: pending.map((c) => ({
              id: c.id,
              title: c.title,
              createdAt: c.createdAt.toISOString(),
            })),
            mentorRows: cohorts.map((m) => ({
              mentor: m.mentorUsername ?? "(no mentor assigned)",
              mentorUsername: m.mentorUsername,
              mentorName: m.mentorName,
              mentorMobile: m.mentorMobile,
              mentees: m.mentees,
              neverSignedIn: m.neverSignedIn,
              idle: m.idle,
              neverSubmitted: m.neverSubmitted,
              recentSubmitters: m.recentSubmitters,
              avgSubs: m.mentees ? m.totalSubs / m.mentees : 0,
              lastSubmission: m.lastSubmission
                ? m.lastSubmission.toISOString()
                : null,
              totalSubs: m.totalSubs,
              evaluated: m.evaluated,
              pending: m.totalSubs - m.evaluated,
              atRisk: previewOf(course.id, m.mentorUsername),
            })),
            assignmentRows: courseAssignments.map((a) => {
              const work = workByAssignment.get(a.id);
              const submitted = work?.submitted ?? 0;
              const totalSubs = work?.totalSubs ?? 0;
              const marked = work?.evaluated ?? 0;
              return {
                id: a.id,
                title: a.title,
                postedAt: a.createdAt.toISOString(),
                dueDate: a.dueDate ? a.dueDate.toISOString() : null,
                overdue: a.dueDate
                  ? a.dueDate.getTime() < now.getTime()
                  : false,
                submitted,
                totalEligible,
                evaluated: marked,
                totalSubs,
                pending: totalSubs - marked,
                notSubmitted: Math.max(0, totalEligible - submitted),
              };
            }),
            neverSignedInList: students
              .filter((s) => !s.lastSeen)
              .map(({ name, username, mentor, email }) => ({
                name,
                username,
                mentor,
                email,
              }))
              .sort((a, b) =>
                (a.mentor ?? "zzz").localeCompare(b.mentor ?? "zzz"),
              ),
            neverSubmittedList: students
              .filter((s) => !s.submitted)
              .map((s) => ({
                name: s.name,
                username: s.username,
                mentor: s.mentor,
                lastSeen: lastSeen(s),
              })),
            idleList: students
              .filter((s) => s.lastSeen && s.lastSeen < staleCutoff)
              .map((s) => ({
                name: s.name,
                username: s.username,
                mentor: s.mentor,
                lastSeen: lastSeen(s),
              })),
          };
        }),
      };
    }),

  /** One mentor's students at risk. A student is listed in one group only. */
  listFlaggedStudents: protectedProcedure
    .input(
      paginationSchema.extend({
        courseId: courseIdSchema,
        /** Null selects students without a mentor. */
        mentorUsername: usernameSchema.nullable(),
        group: z.enum(RISK_GROUPS),
        staleDays: daysSchema,
      }),
    )
    .query(async ({ ctx, input }) => {
      const { currentUser, isMentor, courseIds } = await getCourseScope(
        ctx,
        input.courseId,
      );
      const now = new Date();
      const offset = (input.page - 1) * input.limit;
      const rows = await ctx.db.$queryRaw<
        Array<{
          name: string;
          username: string;
          email: string | null;
          lastSeen: Date | null;
          total: number;
          position: number;
        }>
      >`
        with ${cohortCtes(
          courseIds,
          { stale: daysAgo(now, input.staleDays), recent: now },
          isMentor ? currentUser.username : undefined,
        )}, matching as (
          select name, username, email, "lastSeen",
            (count(*) over ())::int as total,
            (row_number() over (
              order by "lastSeen" asc nulls first, username, copy
            ))::int as position
          from students
          where "mentorUsername" is not distinct from ${input.mentorUsername}
            and risk = ${input.group}
        )
        select * from matching
        where position = 1
          or (position > ${offset} and position <= ${offset + input.limit})
        order by position`;
      return toPage(
        rows
          .filter((row) => row.position > offset)
          .map(({ name, username, email, lastSeen }) => ({
            name,
            username,
            email,
            lastSeen: lastSeen?.toISOString() ?? null,
          })),
        rows[0]?.total ?? 0,
        input,
      );
    }),
});
