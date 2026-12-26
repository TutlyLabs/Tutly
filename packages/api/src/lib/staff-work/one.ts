import { TRPCError } from "@trpc/server";

import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type {
  Failures,
  MissingWork,
  MissingWorkInput,
  StaffWorkPage,
} from "../../schemas/staff-work";
import { toPage } from "../../schemas/common";
import { MOST_POINTS } from "../../schemas/marking";
import { numbersOf } from "../class-numbers";
import { ASSIGNMENT_DRAFT } from "../drafts";
import { oldPileUntil } from "../home/people";
import { IS_MARKED } from "../marked";
import { HAND_INS, LAST_RUN, seenBy } from "../marking";
import { isHiddenPath } from "../template-policy";
import { readTestNames } from "../test-names";
import { studentsOf } from "./list";

type Viewer = Pick<SessionUser, "id" | "username" | "role" | "organizationId">;

const REASONS = 5;
const MOST_PEOPLE = 60;
const MAX_REASON = 160;
/** What the runner reports in place of tests when the code does not start. */
const BROKEN = "<compile error>";

/** The viewer's access is checked before. */
async function workWithCourse(db: Db, id: string) {
  const work = await db.attachment.findFirst({
    where: { id, attachmentType: "ASSIGNMENT" },
    select: {
      id: true,
      title: true,
      submissionMode: true,
      createdAt: true,
      dueDate: true,
      maxSubmissions: true,
      link: true,
      details: true,
      detailsJson: true,
      testNames: true,
      course: { select: { id: true, title: true } },
      class: {
        select: {
          id: true,
          title: true,
          course: { select: { id: true, title: true } },
        },
      },
    },
  });
  const course = work?.course ?? work?.class?.course;
  if (!work || !course) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Assignment not found" });
  }
  return { ...work, course };
}

/** The last tested hand-in of each student, with every result as a row `r`. */
const lastResults = (viewer: Viewer, courseId: string, workId: string) =>
  Prisma.sql`
    from (
      select distinct on (u.username) u.username, s.id as "submissionId",
        run.id as "runId"
      ${HAND_INS} ${LAST_RUN}
      where ${seenBy(viewer, [courseId])} and a.id = ${workId}
        and run.id is not null
      order by u.username, s."submissionDate" desc, s.id
    ) last
    join "SubmissionTestRun" x on x.id = last."runId"
    cross join lateral jsonb_to_recordset(
      case when jsonb_typeof(x."outputSummary"->'results') = 'array'
        then x."outputSummary"->'results' else '[]' end
    ) as r(title text, file text, visibility text, passed boolean, error text)
    where r.title is not null`;

const lastPart = (title: string) => title.split(" > ").pop()!.trim();

async function testsOf(
  db: Db,
  viewer: Viewer,
  courseId: string,
  work: { id: string; testNames: unknown },
) {
  const rows = await db.$queryRaw<
    { title: string; isHidden: boolean; passed: number; total: number }[]
  >`
    select r.title,
      bool_or(coalesce(r.visibility = 'HIDDEN', false)) as "isHidden",
      (count(*) filter (where r.passed))::int as passed,
      count(*)::int as total
    ${lastResults(viewer, courseId, work.id)}
    group by r.title order by min(r.title)`;
  const isBroken = ({ title }: { title: string }) => lastPart(title) === BROKEN;
  const run = rows
    .filter((row) => !isBroken(row))
    .map(({ title, isHidden, passed, total }) => ({
      id: title,
      name: lastPart(title),
      isHidden: isHidden || title.split(" > ").some(isHiddenPath),
      passed,
      total,
    }))
    .sort((a, b) => a.passed / a.total - b.passed / b.total);
  const known = new Set(run.map(({ name }) => name));
  return {
    broken: Math.max(0, ...rows.filter(isBroken).map(({ total }) => total)),
    tests: [
      ...run,
      ...readTestNames(work.testNames)
        .tests.filter((name) => !known.has(lastPart(name)))
        .map((name) => ({
          id: name,
          name,
          isHidden: false,
          passed: 0,
          total: 0,
        })),
    ],
  };
}

interface Numbers {
  handedIn: number;
  toMark: number;
  withoutMark: number;
  average: number | null;
  tested: number;
  allPassed: number;
}

export async function staffWorkPage(
  db: Db,
  viewer: Viewer,
  assignmentId: string,
  now = new Date(),
): Promise<StaffWorkPage> {
  const work = await workWithCourse(db, assignmentId);
  const { course } = work;
  const [[numbers], [enrolled], tests, classNumbers] = await Promise.all([
    db.$queryRaw<Numbers[]>`
      select count(distinct u.username)::int as "handedIn",
        (count(*) filter (where not ${IS_MARKED}
          and s."submissionDate" >= ${oldPileUntil(now)}))::int as "toMark",
        (count(*) filter (where not ${IS_MARKED}))::int as "withoutMark",
        round(avg(
          case when own.score > ${MOST_POINTS} then ${MOST_POINTS} else own.score end
        ), 1)::float as average,
        (count(distinct u.username) filter (where run.total > 0))::int
          as tested,
        (count(distinct u.username) filter (where run.passed = run.total))::int
          as "allPassed"
      ${HAND_INS} ${LAST_RUN}
      left join lateral (
        select sum(p.score) as score from "Point" p
        where p."submissionId" = s.id and p.category <> 'TESTS'
      ) own on true
      where ${seenBy(viewer, [course.id])} and a.id = ${assignmentId}`,
    db.$queryRaw<{ students: number }[]>`
      select count(distinct e.username)::int as students
      from "EnrolledUsers" e
      where e."courseId" = ${course.id} and ${studentsOf(viewer)}`,
    testsOf(db, viewer, course.id, work),
    work.class ? numbersOf(db, course.id) : null,
  ]);
  const { class: cls } = work;
  return {
    id: work.id,
    title: work.title,
    course,
    class: cls && {
      id: cls.id,
      title: cls.title,
      number: classNumbers?.get(cls.id) ?? null,
    },
    mode: work.submissionMode,
    addedAt: work.createdAt,
    dueDate: work.dueDate,
    attempts: work.maxSubmissions,
    link: work.link,
    details: work.details?.trim() ? work.details : null,
    detailsJson: work.detailsJson,
    students: enrolled?.students ?? 0,
    ...numbers!,
    ...tests,
  };
}

/** Students who have not handed it in, with who has begun. */
export async function missingWork(
  db: Db,
  viewer: Viewer,
  { assignmentId, search, ...page }: MissingWorkInput,
): Promise<MissingWork> {
  const { course } = await workWithCourse(db, assignmentId);
  const missing = Prisma.sql`
    from "User" u
    where exists (
      select 1 from "EnrolledUsers" e
      where e."courseId" = ${course.id} and e.username = u.username
        and ${studentsOf(viewer)}
    ) and not exists (
      select 1 from submission s
      join "EnrolledUsers" e on e.id = s."enrolledUserId"
      where s."attachmentId" = ${assignmentId} and s.status = 'SUBMITTED'
        and e.username = u.username
    ) ${
      search
        ? Prisma.sql`and (strpos(lower(u.name), lower(${search})) > 0
            or strpos(lower(u.username), lower(${search})) > 0)`
        : Prisma.empty
    }`;
  const [rows, [count]] = await Promise.all([
    db.$queryRaw<
      {
        id: string;
        username: string;
        name: string;
        image: string | null;
        startedAt: Date | null;
      }[]
    >`
      select u.id, u.username, u.name, u.image, greatest(
        (
          select d."updatedAt" from "PlaygroundDraft" d
          where d."userId" = u.id
            and d.key = ${`${ASSIGNMENT_DRAFT}${assignmentId}`}
        ),
        (
          select max(s."updatedAt") from submission s
          join "EnrolledUsers" e on e.id = s."enrolledUserId"
          where s."attachmentId" = ${assignmentId}
            and e.username = u.username
        )
      ) as "startedAt"
      ${missing}
      order by u.name, u.username
      limit ${page.limit} offset ${(page.page - 1) * page.limit}`,
    db.$queryRaw<{ total: number }[]>`
      select count(*)::int as total ${missing}`,
  ]);
  return toPage(
    rows.map(({ startedAt, ...person }) => ({ person, startedAt })),
    count?.total ?? 0,
    page,
  );
}

const COLOURS = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

/** The line of an error that says what is wrong, without where. */
export function reasonOf(error: string | null) {
  const line = (error ?? "")
    .replace(COLOURS, "")
    .split("\n")
    .map((part) => part.trim())
    .find((part) => part && !part.startsWith("at "));
  if (!line) return "No message";
  const text = line.replace(
    /^(?:Error|AssertionError|TestingLibrary\w*):\s*/,
    "",
  );
  return text.length > MAX_REASON ? `${text.slice(0, MAX_REASON)}…` : text;
}

/** Why one test fails, and for whom. */
export async function workFailures(
  db: Db,
  viewer: Viewer,
  assignmentId: string,
  test: string,
): Promise<Failures> {
  const { course } = await workWithCourse(db, assignmentId);
  const rows = await db.$queryRaw<
    {
      submissionId: string;
      error: string | null;
      id: string;
      username: string;
      name: string;
      image: string | null;
    }[]
  >`
    select failed."submissionId", failed.error, u.id, u.username, u.name,
      u.image
    from (
      select last.username, last."submissionId", left(r.error, 2000) as error
      ${lastResults(viewer, course.id, assignmentId)}
        and r.title = ${test} and not coalesce(r.passed, false)
    ) failed
    join "User" u on u.username = failed.username
    order by u.name, u.username`;
  const counts = new Map<string, number>();
  for (const { error } of rows) {
    const text = reasonOf(error);
    counts.set(text, (counts.get(text) ?? 0) + 1);
  }
  return {
    total: rows.length,
    reasons: [...counts]
      .map(([text, count]) => ({ text, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, REASONS),
    people: rows
      .slice(0, MOST_PEOPLE)
      .map(({ submissionId, id, username, name, image }) => ({
        person: { id, username, name, image },
        submissionId,
      })),
  };
}
