import type { Db } from "@tutly/db";
import type { TestStage } from "@tutly/utils/papers";
import { Prisma } from "@tutly/db/client";
import { fullMarks, questionCount, stageOf } from "@tutly/utils/papers";

import type { TRPCContext } from "../../trpc";
import { readPaper } from "../../schemas/papers";
import { isStaff, requireUser } from "../authorization";
import { timesOf } from "./access";

const ROW = {
  id: true,
  title: true,
  opensAt: true,
  dueDate: true,
  minutes: true,
  paper: true,
  createdAt: true,
  course: { select: { id: true, title: true } },
} satisfies Prisma.AttachmentSelect;

export interface StaffTest {
  id: string;
  title: string;
  course: { id: string; title: string };
  stage: "draft" | "planned" | "open" | "closed" | "released";
  opensAt: Date | null;
  closesAt: Date | null;
  minutes: number | null;
  questions: number;
  /** In hundredths. */
  marks: number;
  writing: number;
  handedIn: number;
  /** Answers nobody has read yet. */
  unread: number;
  /** In hundredths, once somebody has a total. */
  average: number | null;
}

const countWork = (db: Db, ids: string[], mentor: string | null) =>
  db.$queryRaw<
    {
      testId: string;
      writing: number;
      handedIn: number;
      unread: number;
      average: number | null;
    }[]
  >`
    select s."attachmentId" as "testId",
      (count(*) filter (where s.status = 'IN_PROGRESS'))::int as writing,
      (count(*) filter (where s.status = 'SUBMITTED'))::int as "handedIn",
      coalesce(sum(jsonb_array_length(jsonb_path_query_array(
        s.sitting, '$.marks.points[*] ? (@ == null)'))), 0)::int as unread,
      round(avg((s.sitting->'marks'->>'total')::int))::int as average
    from submission s join "EnrolledUsers" e on e.id = s."enrolledUserId"
    where s."attachmentId" = any(${ids}) and s.sitting is not null
      and ${mentor ? Prisma.sql`e."mentorUsername" = ${mentor}` : Prisma.sql`true`}
    group by s."attachmentId"`;

/** Drafts and what is still to come first, then the newest. */
export async function staffTests(
  ctx: TRPCContext,
  { courseId }: { courseId?: string },
): Promise<StaffTest[]> {
  const user = requireUser(ctx);
  const mentor = isStaff(user) ? null : user.username;
  const rows = await ctx.db.attachment.findMany({
    where: {
      attachmentType: "TEST",
      ...(courseId && { courseId }),
      ...(mentor && { opensAt: { not: null } }),
      course: mentor
        ? { enrolledUsers: { some: { mentorUsername: mentor } } }
        : {
            OR: [
              { createdById: user.id },
              { courseAdmins: { some: { id: user.id } } },
              { enrolledUsers: { some: { username: user.username } } },
            ],
            createdBy: { organizationId: user.organizationId },
          },
    },
    select: ROW,
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const work = new Map(
    (
      await countWork(
        ctx.db,
        rows.map(({ id }) => id),
        mentor,
      )
    ).map(({ testId, ...counts }) => [testId, counts]),
  );
  const now = new Date();
  const order = { open: 0, draft: 1, planned: 1, closed: 2, released: 3 };
  return rows
    .flatMap(({ course, dueDate, paper: stored, createdAt, ...row }) => {
      if (!course) return [];
      const paper = readPaper(stored);
      const stage: StaffTest["stage"] = !row.opensAt
        ? "draft"
        : row.opensAt > now
          ? "planned"
          : dueDate && dueDate > now
            ? "open"
            : paper.marksShownAt
              ? "released"
              : "closed";
      const counts = work.get(row.id);
      return [
        {
          ...row,
          course,
          stage,
          closesAt: dueDate,
          questions: questionCount(paper),
          marks: fullMarks(paper),
          writing: counts?.writing ?? 0,
          handedIn: counts?.handedIn ?? 0,
          unread: counts?.unread ?? 0,
          average: counts?.average ?? null,
          createdAt,
        },
      ];
    })
    .sort(
      (a, b) =>
        order[a.stage] - order[b.stage] ||
        b.createdAt.getTime() - a.createdAt.getTime(),
    )
    .map(({ createdAt: _, ...row }) => row);
}

export interface StudentTest {
  id: string;
  title: string;
  course: { id: string; title: string };
  stage: TestStage;
  opensAt: Date;
  closesAt: Date;
  /** The own time, with the extra minutes of this student. */
  minutes: number | null;
  /** While writing. */
  endsAt: Date | null;
  questions: number;
  marks: number;
  /** In hundredths, once the marks are released. */
  total: number | null;
}

/** Every test this student knows about, the next one first. */
export async function studentTests(
  ctx: TRPCContext,
  { courseId }: { courseId?: string },
): Promise<StudentTest[]> {
  const { username, role } = requireUser(ctx);
  if (role !== "STUDENT") return [];
  const rows = await ctx.db.attachment.findMany({
    where: {
      attachmentType: "TEST",
      opensAt: { not: null },
      ...(courseId && { courseId }),
      course: { isPublished: true, enrolledUsers: { some: { username } } },
    },
    select: {
      ...ROW,
      submissions: {
        where: { enrolledUser: { username } },
        select: { status: true, editTime: true, sitting: true },
        orderBy: { createdAt: "asc" },
        take: 1,
      },
    },
    orderBy: { opensAt: "desc" },
    take: 100,
  });
  const now = new Date();
  const tests = rows.flatMap((row) => {
    const paper = readPaper(row.paper);
    const times = timesOf({ ...row, closesAt: row.dueDate });
    if (!times || !row.course) return [];
    if (paper.only && !paper.only.includes(username)) return [];
    const [own] = row.submissions;
    const stage = stageOf(
      times,
      own?.sitting
        ? { endsAt: own.editTime, isHandedIn: own.status === "SUBMITTED" }
        : null,
      now,
    );
    const total = (
      own?.sitting as { marks?: { total: number | null } } | undefined
    )?.marks?.total;
    const extra = paper.needs[username]?.extraMinutes ?? 0;
    return [
      {
        id: row.id,
        title: row.title,
        course: row.course,
        stage,
        ...times,
        minutes: times.minutes === null ? null : times.minutes + extra,
        endsAt: stage === "writing" && own ? own.editTime : null,
        questions: questionCount(paper),
        marks: fullMarks(paper),
        total: paper.marksShownAt ? (total ?? null) : null,
      },
    ];
  });
  const isAhead = ({ stage }: StudentTest) =>
    stage === "soon" || stage === "open" || stage === "writing";
  return [
    ...tests
      .filter(isAhead)
      .sort((a, b) => a.opensAt.getTime() - b.opensAt.getTime()),
    ...tests.filter((test) => !isAhead(test)),
  ];
}
