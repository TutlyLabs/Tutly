import { TRPCError } from "@trpc/server";

import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type {
  MarkingList,
  MarkingListInput,
  MarkingOverview,
  MarkingQueue,
  SaveMark,
} from "../schemas/marking";
import { toPage } from "../schemas/common";
import { numbersOf } from "./class-numbers";
import { oldPileUntil } from "./home/people";
import { runningCourses } from "./home/teaching";
import { withLock } from "./idempotency";
import { HAS_OWN_POINTS, IS_MARKED } from "./marked";
import { SELF_REPORTED_TEST_TRIGGER } from "./submission-rules";
import { feedbackChange } from "./submission-writes";

type Viewer = Pick<SessionUser, "id" | "username" | "role" | "organizationId">;

const SENTENCES = 6;
const MAX_SENTENCE = 80;

/** The last official run of the submission `s`. */
export const LAST_RUN = Prisma.sql`left join lateral (
  select x.id, x."visiblePassed" + x."hiddenPassed" as passed,
    x."visibleTotal" + x."hiddenTotal" as total
  from "SubmissionTestRun" x
  where x."submissionId" = s.id and x.trigger <> ${SELF_REPORTED_TEST_TRIGGER}
    and x."visibleTotal" + x."hiddenTotal" > 0
  order by x."createdAt" desc limit 1
) run on true`;

const isMentor = ({ role }: Viewer) => role === "MENTOR";

/** Hand-ins of students the viewer may mark: a mentor has the own group. */
export const seenBy = (viewer: Viewer, courseIds: string[]) => Prisma.sql`
  s.status = 'SUBMITTED' and e."courseId" = any(${courseIds}::text[])
  ${
    isMentor(viewer)
      ? Prisma.sql`and e."mentorUsername" = ${viewer.username}`
      : Prisma.empty
  }`;

export const HAND_INS = Prisma.sql`
  from submission s
  join "EnrolledUsers" e on e.id = s."enrolledUserId"
  join "User" u on u.username = e.username and u.role = 'STUDENT'
  join "Attachment" a
    on a.id = s."attachmentId" and a."attachmentType" = 'ASSIGNMENT'`;

function coursesOf(db: Db, viewer: Viewer, now: Date) {
  if (!isMentor(viewer)) return runningCourses(db, viewer, now);
  return db.course.findMany({
    where: {
      isPublished: true,
      OR: [{ endDate: null }, { endDate: { gte: now } }],
      enrolledUsers: { some: { mentorUsername: viewer.username } },
    },
    select: { id: true, title: true },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
}

type Course = Awaited<ReturnType<typeof coursesOf>>[number];

/** Names an assignment with its course and the number of its class. */
async function namesFor(db: Db, courses: readonly Course[]) {
  const numbers = new Map(
    (await Promise.all(courses.map(({ id }) => numbersOf(db, id)))).flatMap(
      (map) => [...map],
    ),
  );
  const titles = new Map(courses.map(({ id, title }) => [id, title]));
  return (row: {
    workId: string;
    title: string;
    courseId: string;
    classId: string | null;
  }) => ({
    id: row.workId,
    title: row.title,
    courseId: row.courseId,
    courseTitle: titles.get(row.courseId) ?? "",
    classNumber: (row.classId ? numbers.get(row.classId) : null) ?? null,
  });
}

interface PileRow {
  workId: string;
  title: string;
  courseId: string;
  classId: string | null;
  toMark: number;
  marked: number;
  older: number;
  handedIn: number;
  since: Date | null;
}

export async function markingOverview(
  db: Db,
  viewer: Viewer,
  now = new Date(),
): Promise<MarkingOverview> {
  const olderThan = oldPileUntil(now);
  const courses = await coursesOf(db, viewer, now);
  const ids = courses.map(({ id }) => id);
  const recent = Prisma.sql`s."submissionDate" >= ${olderThan}`;
  const [rows, [own], nameOf] = await Promise.all([
    db.$queryRaw<PileRow[]>`
      select a.id as "workId", a.title, e."courseId", a."classId",
        (count(*) filter (where not ${IS_MARKED} and ${recent}))::int
          as "toMark",
        (count(*) filter (where ${IS_MARKED}))::int as marked,
        (count(*) filter (where not ${IS_MARKED} and not ${recent}))::int
          as older,
        count(*)::int as "handedIn",
        min(s."submissionDate") filter (
          where not ${IS_MARKED} and ${recent}
        ) as since
      ${HAND_INS} where ${seenBy(viewer, ids)}
      group by a.id, e."courseId"
      order by max(s."submissionDate") desc, a.id`,
    db.$queryRaw<{ recently: number; average: number | null }[]>`
      select count(distinct r."submissionId")::int as recently,
        round(avg(p.score), 1)::float as average
      from "SubmissionReview" r
      left join "Point" p on p."submissionId" = r."submissionId"
        and p.category = 'OTHER'
      where r."reviewerId" = ${viewer.id} and r.status = 'REVIEWED'
        and r."reviewedAt" >= ${olderThan}`,
    namesFor(db, courses),
  ]);
  const sum = (key: "toMark" | "marked" | "older") =>
    rows.reduce((total, row) => total + row[key], 0);
  const since = rows.flatMap((row) => row.since ?? []);
  return {
    courses,
    toMark: sum("toMark"),
    marked: sum("marked"),
    older: sum("older"),
    piles: rows
      .filter(({ toMark }) => toMark > 0)
      .map((row) => ({
        ...nameOf(row),
        toMark: row.toMark,
        marked: row.marked,
        handedIn: row.handedIn,
      })),
    own: {
      recently: own?.recently ?? 0,
      average: own?.average ?? null,
      waitingSince: since.sort((a, b) => a.getTime() - b.getTime())[0] ?? null,
    },
  };
}

/** What waits for a mark in each course, without the old pile. */
export async function toMarkByCourse(
  db: Db,
  viewer: Viewer,
  now = new Date(),
): Promise<Map<string, number>> {
  const courses = await coursesOf(db, viewer, now);
  const rows = await db.$queryRaw<{ courseId: string; count: number }[]>`
    select e."courseId", count(*)::int as count ${HAND_INS}
    where ${seenBy(
      viewer,
      courses.map(({ id }) => id),
    )}
      and s."submissionDate" >= ${oldPileUntil(now)} and not ${IS_MARKED}
    group by e."courseId"`;
  return new Map(rows.map(({ courseId, count }) => [courseId, count]));
}

/** The number in the menu. Must agree with the first tab of the page. */
export async function countToMark(db: Db, viewer: Viewer, now = new Date()) {
  const counts = await toMarkByCourse(db, viewer, now);
  return [...counts.values()].reduce((sum, count) => sum + count, 0);
}

interface HandInRow {
  id: string;
  userId: string;
  username: string;
  name: string;
  image: string | null;
  workId: string;
  title: string;
  courseId: string;
  classId: string | null;
  handedInAt: Date;
  passed: number | null;
  total: number | null;
  isMarked: boolean;
  isByTests: boolean;
  /** The mark a person gave. */
  own: number | null;
}

const testsOf = ({ passed, total }: Pick<HandInRow, "passed" | "total">) =>
  passed !== null && total !== null ? { passed, total } : null;

const personOf = ({
  userId,
  username,
  name,
  image,
}: Pick<HandInRow, "userId" | "username" | "name" | "image">) => ({
  id: userId,
  username,
  name,
  image,
});

/** What a person gave, without the points of the tests. */
const OWN = Prisma.sql`left join lateral (
  select sum(p.score)::int as score from "Point" p
  where p."submissionId" = s.id and p.category <> 'TESTS'
) own on true`;

export async function markingList(
  db: Db,
  viewer: Viewer,
  { tab, courseId, assignmentId, search, ...page }: MarkingListInput,
  now = new Date(),
): Promise<MarkingList> {
  const all = await coursesOf(db, viewer, now);
  const courses = courseId ? all.filter(({ id }) => id === courseId) : all;
  const recent = Prisma.sql`s."submissionDate" >= ${oldPileUntil(now)}`;
  const inTab = {
    toMark: Prisma.sql`not ${IS_MARKED} and ${recent}`,
    older: Prisma.sql`not ${IS_MARKED} and not ${recent}`,
    marked: IS_MARKED,
  }[tab];
  const where = Prisma.sql`${seenBy(
    viewer,
    courses.map(({ id }) => id),
  )} and ${inTab}
    ${assignmentId ? Prisma.sql`and a.id = ${assignmentId}` : Prisma.empty}
    ${
      search
        ? Prisma.sql`and (strpos(lower(u.name), lower(${search})) > 0
            or strpos(lower(u.username), lower(${search})) > 0)`
        : Prisma.empty
    }`;
  // What waits longest comes first, everything else from the newest.
  const order =
    tab === "toMark"
      ? Prisma.sql`s."submissionDate", s.id`
      : Prisma.sql`s."submissionDate" desc, s.id`;
  const [rows, [count], nameOf] = await Promise.all([
    db.$queryRaw<HandInRow[]>`
      select s.id, u.id as "userId", u.username, u.name, u.image,
        a.id as "workId", a.title, e."courseId", a."classId",
        s."submissionDate" as "handedInAt", run.passed, run.total,
        ${IS_MARKED} as "isMarked", not ${HAS_OWN_POINTS} as "isByTests",
        own.score as own
      ${HAND_INS} ${LAST_RUN} ${OWN}
      where ${where} order by ${order}
      limit ${page.limit} offset ${(page.page - 1) * page.limit}`,
    db.$queryRaw<{ total: number }[]>`
      select count(*)::int as total ${HAND_INS} where ${where}`,
    namesFor(db, courses),
  ]);
  return toPage(
    rows.map((row) => ({
      id: row.id,
      person: personOf(row),
      work: nameOf(row),
      handedInAt: row.handedInAt,
      tests: testsOf(row),
      own: row.own,
      isByTests: row.isMarked && row.isByTests,
    })),
    count?.total ?? 0,
    page,
  );
}

interface QueueRow
  extends Omit<HandInRow, "workId" | "title" | "courseId" | "classId"> {
  testScore: number | null;
  testMax: number | null;
  words: string | null;
  mayShow: boolean;
  link: string | null;
  attempt: number;
  attempts: number;
}

export async function markingQueue(
  db: Db,
  viewer: Viewer,
  assignmentId: string,
  now = new Date(),
): Promise<MarkingQueue> {
  const work = await db.attachment.findFirst({
    where: { id: assignmentId, attachmentType: "ASSIGNMENT" },
    select: {
      id: true,
      title: true,
      details: true,
      detailsJson: true,
      submissionMode: true,
      classId: true,
      course: { select: { id: true, title: true } },
      class: { select: { course: { select: { id: true, title: true } } } },
    },
  });
  const course = work?.course ?? work?.class?.course;
  if (!work || !course) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Assignment not found" });
  }
  const [rows, withProject, sentences, nameOf] = await Promise.all([
    db.$queryRaw<QueueRow[]>`
      select s.id, u.id as "userId", u.username, u.name, u.image,
        s."submissionDate" as "handedInAt", run.passed, run.total,
        ${IS_MARKED} as "isMarked", not ${HAS_OWN_POINTS} as "isByTests",
        own.score as own, t.score as "testScore", t."maxScore" as "testMax",
        s."overallFeedback" as words, s."submissionLink" as link,
        s."feedbackSharedById" is not null as "mayShow",
        (row_number() over (
          partition by s."enrolledUserId" order by s."submissionDate", s.id
        ))::int as attempt,
        (count(*) over (partition by s."enrolledUserId"))::int as attempts
      ${HAND_INS} ${LAST_RUN}
      left join "Point" t on t."submissionId" = s.id and t.category = 'TESTS'
      ${OWN}
      where ${seenBy(viewer, [course.id])} and a.id = ${assignmentId}
      order by ${IS_MARKED}, s."submissionDate" < ${oldPileUntil(now)},
        s."submissionDate", s.id
      limit 2000`,
    db.attachment.count({
      where: { id: work.id, sandboxTemplate: { not: null } },
    }),
    ownSentences(db, viewer.id),
    namesFor(db, [course]),
  ]);
  return {
    work: {
      ...nameOf({ ...work, workId: work.id, courseId: course.id }),
      details: work.details?.trim() ? work.details : null,
      detailsJson: work.detailsJson,
      mode: work.submissionMode,
      // Projects are in the file storage. The column is from before that.
      hasProject: work.submissionMode === "SANDBOX" || withProject > 0,
    },
    items: rows.map((row) => ({
      id: row.id,
      person: personOf(row),
      handedInAt: row.handedInAt,
      tests: testsOf(row),
      isMarked: row.isMarked,
      isByTests: row.isMarked && row.isByTests,
      own: row.own,
      byTests:
        row.testScore === null
          ? null
          : { score: row.testScore, maxScore: row.testMax },
      words: row.words ?? "",
      mayShow: row.mayShow,
      link: row.link,
      attempt: row.attempt,
      attempts: row.attempts,
    })),
    sentences,
  };
}

/** Short sentences the viewer wrote before, to use them again. */
async function ownSentences(db: Db, reviewerId: string) {
  const rows = await db.$queryRaw<{ text: string }[]>`
    select min(text) as text from (
      select trim(feedback) as text, "reviewedAt" from "SubmissionReview"
      where "reviewerId" = ${reviewerId} and feedback is not null
      order by "reviewedAt" desc nulls last limit 500
    ) written
    where length(text) between 3 and ${MAX_SENTENCE}
      and strpos(text, chr(10)) = 0
    group by lower(text)
    order by count(*) desc, max("reviewedAt") desc nulls last
    limit ${SENTENCES}`;
  return rows.map(({ text }) => text);
}

/** The mark and the words together, so that neither is stored without the other. */
export function saveMark(
  db: Db,
  viewer: Viewer,
  submission: { id: string; attachmentId: string },
  { score: wanted, words, mayShow }: SaveMark,
  now = new Date(),
) {
  const submissionId = submission.id;
  return withLock(db, ["points", submissionId], async (tx) => {
    // Older marks have points in several categories. Together they are the mark.
    const own = { submissionId, category: { not: "TESTS" as const } };
    const { _sum } = await tx.point.aggregate({
      where: own,
      _sum: { score: true },
    });
    const before = _sum.score;
    const score = wanted === undefined ? before : wanted;
    if (wanted !== undefined) {
      await tx.point.deleteMany({ where: own });
      if (wanted !== null) {
        await tx.point.create({
          data: { submissionId, category: "OTHER", score: wanted },
        });
      }
    }
    const feedback = words || null;
    const review = {
      reviewerId: viewer.id,
      status: score === null ? "NEEDS_REVIEW" : "REVIEWED",
      reviewedAt: score === null ? null : now,
      feedback,
    } as const;
    await tx.submissionReview.upsert({
      where: { submissionId },
      create: {
        submissionId,
        assignmentId: submission.attachmentId,
        ...review,
      },
      update: review,
    });
    const stored = await tx.submission.findUniqueOrThrow({
      where: { id: submissionId },
      select: { overallFeedback: true, feedbackSharedById: true },
    });
    // Who only changes the mark has not agreed to the words of somebody else.
    const isAgreed =
      stored.feedbackSharedById !== null && stored.overallFeedback === feedback;
    await tx.submission.update({
      where: { id: submissionId },
      data: {
        ...feedbackChange(stored, feedback),
        ...(mayShow !== undefined &&
          !(mayShow && isAgreed) && {
            feedbackSharedById: mayShow && feedback ? viewer.id : null,
          }),
      },
    });
    const isNew = score !== null && score !== before;
    if (isNew) {
      await tx.events.create({
        data: {
          eventCategory: "ASSIGNMENT_EVALUATION",
          causedById: viewer.id,
          eventCategoryDataId: submissionId,
        },
      });
    }
    return { isNew, score };
  });
}
