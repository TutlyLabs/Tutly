import type { z } from "zod";
import { TRPCError } from "@trpc/server";

import type { Prisma } from "@tutly/db/browser";
import type { QuestionKind } from "@tutly/utils/papers";
import { resolveClientIp } from "@tutly/auth/client-ip";
import { fullMarks, paperProblems, questionCount } from "@tutly/utils/papers";

import type { StoredPaper, testInputSchema } from "../../schemas/papers";
import type { TRPCContext } from "../../trpc";
import type { Transaction } from "../idempotency";
import type { Test } from "./access";
import { enqueueAndForget } from "../../jobs/enqueue";
import { tellTest } from "../../jobs/tell-test";
import { requireCourseManageAccess, requireUser } from "../authorization";
import { withLock } from "../idempotency";
import { loadTest, requireTestToManage, timesOf } from "./access";
import { forgetLiveTest } from "./live";
import { questionIdsOf } from "./questions";
import { sqlTime } from "./sitting";

const refuse = (message: string, code: "BAD_REQUEST" | "CONFLICT") =>
  new TRPCError({ code, message });

const exercisesOf = (paper: Pick<StoredPaper, "parts">) =>
  paper.parts.flatMap((part) =>
    part.items.flatMap((item) => item.exercise ?? []),
  );

/** Questions of the college that this teacher can see. */
async function requireKnownSources(
  ctx: TRPCContext,
  paper: Pick<StoredPaper, "parts">,
  testId: string | undefined,
  organizationId: string | null,
) {
  const { id } = requireUser(ctx);
  const questions = questionIdsOf(paper);
  const exercises = exercisesOf(paper);
  const [known, own] = await Promise.all([
    questions.length === 0
      ? 0
      : ctx.db.question.count({
          where: {
            id: { in: questions },
            organizationId: organizationId ?? "",
            OR: [{ isShared: true }, { createdById: id }],
          },
        }),
    exercises.length === 0
      ? 0
      : ctx.db.attachment.count({
          where: { id: { in: exercises }, partOfId: testId ?? "" },
        }),
  ]);
  if (known !== questions.length || own !== exercises.length)
    throw refuse("A question of this test no longer exists", "BAD_REQUEST");
}

/** What has to be true before students hear about a test. */
function requireReady(input: {
  opensAt: Date | null;
  closesAt: Date | null;
  minutes: number | null;
  paper: Pick<StoredPaper, "parts">;
}) {
  const times = timesOf(input);
  const problems = paperProblems(input.paper as StoredPaper);
  if (!times) problems.unshift("Say when the test closes");
  else if (times.closesAt <= times.opensAt)
    problems.unshift("The test closes before it opens");
  else if (
    times.minutes !== null &&
    times.minutes * 60_000 > times.closesAt.getTime() - times.opensAt.getTime()
  )
    problems.unshift(
      "The test is open for a shorter time than students need to write it",
    );
  if (problems.length > 0) throw refuse(problems.join(". "), "BAD_REQUEST");
}

const asJson = (paper: StoredPaper) =>
  paper as unknown as Prisma.InputJsonValue;

const isSamePaper = (a: StoredPaper, b: StoredPaper) =>
  JSON.stringify([a.parts, a.shuffleQuestions, a.shuffleOptions]) ===
  JSON.stringify([b.parts, b.shuffleQuestions, b.shuffleOptions]);

/** Everybody who is writing gets the end that the new times give them. */
const moveEnds = (tx: Transaction, test: Test) => {
  const times = timesOf(test);
  if (!times) return;
  const closes = sqlTime(times.closesAt);
  return tx.$executeRaw`
    update submission s
    set "editTime" = least(
        ${closes},
        s."createdAt" + make_interval(mins => ${times.minutes ?? 1_000_000}::int)
      ) + make_interval(mins => (s.sitting->>'extraMinutes')::int)
    where s."attachmentId" = ${test.id} and s.status = 'IN_PROGRESS'
      and s.sitting is not null`;
};

/**
 * Makes a test, or changes one. Without `opensAt` it is a draft that no student
 * knows about. Once somebody has started, the questions stay as they are.
 */
export async function saveTest(
  ctx: TRPCContext,
  input: z.infer<typeof testInputSchema>,
): Promise<{ id: string }> {
  const { testId, courseId, title, details, opensAt, minutes } = input;
  const course = await requireCourseManageAccess(ctx, courseId);
  if (testId) await requireTestToManage(ctx, testId);
  await requireKnownSources(
    ctx,
    input.paper,
    testId,
    course.createdBy.organizationId,
  );
  if (opensAt) requireReady(input);

  const data = {
    title,
    details: details ?? null,
    courseId,
    opensAt,
    dueDate: input.closesAt,
    minutes,
  };
  if (!testId) {
    const paper: StoredPaper = {
      ...input.paper,
      messages: [],
      corrections: {},
      checked: [],
    };
    const made = await ctx.db.attachment.create({
      data: {
        ...data,
        attachmentType: "TEST",
        submissionMode: "EXTERNAL_LINK",
        maxSubmissions: 1,
        paper: asJson(paper),
      },
      select: { id: true },
    });
    if (opensAt) await tellStudents(made.id);
    return made;
  }

  await withLock(ctx.db, ["test", testId], async (tx) => {
    const before = await loadTest(tx, testId);
    // What has happened since stays, whatever the page of the teacher knows.
    const { messages, corrections, checked } = before.paper;
    const { marksShownAt, answersShownAt } = before.paper;
    const paper: StoredPaper = {
      ...input.paper,
      messages,
      corrections,
      checked,
      marksShownAt,
      answersShownAt,
    };
    const started = await tx.submission.count({
      where: { attachmentId: testId },
    });
    if (started > 0) {
      if (!isSamePaper(before.paper, paper))
        throw refuse(
          "Students have started already, so the questions cannot be changed",
          "CONFLICT",
        );
      if (!opensAt || before.courseId !== courseId)
        throw refuse(
          "Students have started already, so the test cannot be taken back",
          "CONFLICT",
        );
    }
    await tx.attachment.update({
      where: { id: testId },
      data: { ...data, paper: asJson(paper) },
      select: { id: true },
    });
    if (started > 0) await moveEnds(tx, await loadTest(tx, testId));
    else
      await tx.attachment.deleteMany({
        where: { partOfId: testId, id: { notIn: exercisesOf(paper) } },
      });
  });
  forgetLiveTest(testId);
  if (opensAt) await tellStudents(testId);
  return { id: testId };
}

/** Once, however often the test is changed afterwards. */
const tellStudents = (testId: string) =>
  enqueueAndForget(tellTest, { testId }, { key: `planned:${testId}` });

/** Everything a teacher has set, for the page where it is changed. */
export async function getTest(ctx: TRPCContext, testId: string) {
  const { course, ...test } = await requireTestToManage(ctx, testId);
  const [started, questions, exercises] = await Promise.all([
    ctx.db.submission.count({ where: { attachmentId: testId } }),
    ctx.db.question.findMany({
      where: { id: { in: questionIdsOf(test.paper) } },
      select: { id: true, kind: true, text: true },
    }),
    ctx.db.attachment.findMany({
      where: { partOfId: testId },
      select: { id: true, title: true },
    }),
  ]);
  /** What stands behind the items, by the id of the question or exercise. */
  const sources: Record<
    string,
    { kind: QuestionKind | "EXERCISE"; text: string }
  > = {};
  for (const { id, kind, text } of questions) sources[id] = { kind, text };
  for (const { id, title } of exercises)
    sources[id] = { kind: "EXERCISE", text: title };
  return {
    ...test,
    course: { id: course.id, title: course.title },
    questions: questionCount(test.paper as Parameters<typeof questionCount>[0]),
    marks: fullMarks(test.paper as Parameters<typeof fullMarks>[0]),
    problems: paperProblems(test.paper),
    sources,
    started,
  };
}

/** Who writes, and the network the teacher is in, to allow only that one. */
export async function aroundTest(ctx: TRPCContext, courseId: string) {
  await requireCourseManageAccess(ctx, courseId);
  const rows = await ctx.db.enrolledUsers.findMany({
    where: { courseId, user: { role: "STUDENT" } },
    select: {
      user: { select: { id: true, name: true, username: true, image: true } },
    },
    distinct: ["username"],
    orderBy: { username: "asc" },
  });
  return {
    students: rows.map(({ user }) => user),
    network: resolveClientIp(ctx.headers),
  };
}

/** Only while nobody has written anything. */
export async function deleteTest(ctx: TRPCContext, testId: string) {
  await requireTestToManage(ctx, testId);
  await withLock(ctx.db, ["test", testId], async (tx) => {
    const started = await tx.submission.count({
      where: { attachmentId: testId },
    });
    if (started > 0)
      throw refuse(
        "Students have written this test, so it cannot be deleted",
        "CONFLICT",
      );
    await tx.attachment.delete({ where: { id: testId }, select: { id: true } });
  });
  return { id: testId };
}
