import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import type { CodeRun, Language } from "@tutly/utils/code-run";
import { LANGUAGES } from "@tutly/utils/code-run";

import type { Transaction } from "../idempotency";
import type { LoadedExercise } from "./store";
import { withLock } from "../idempotency";
import { buildRun, starterOf } from "./build-run";
import { hasOutdated, readRecheck } from "./recheck";
import {
  countPoints,
  HAND_IN,
  handInSummarySchema,
  toSummary,
} from "./results";
import { readSavedCode } from "./saved-code";
import { loadExercise } from "./store";

const MOST_HAND_INS = 200;
const OPEN = ["QUEUED" as const, "RUNNING" as const];

const refuse = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });

interface HandIn {
  /** Of the run. The same id again gives the same hand-in back. */
  id?: string;
  exercise: LoadedExercise;
  userId: string;
  enrolledUserId: string;
  language: Language;
  code: string;
  /** The time is over: also counts after the last try, or while one waits. */
  isFinal?: boolean;
}

/** Held by whoever hands in for this student. */
export const lockOf = (exerciseId: string, enrolledUserId: string) => [
  "exercise",
  exerciseId,
  enrolledUserId,
];

/**
 * A student has one submission for each exercise, and every hand-in is a run of
 * it. So handing in ten times never counts ten times.
 */
async function createHandIn(
  tx: Transaction,
  { id = randomUUID(), exercise, language, code, isFinal, ...who }: HandIn,
) {
  const repeated = await tx.submissionTestRun.findUnique({ where: { id } });
  if (repeated) return { run: repeated, isFirst: false, isRepeated: true };

  if (!exercise.exercise.languages.includes(language))
    throw refuse(
      `This exercise cannot be solved in ${LANGUAGES[language].name}.`,
    );
  if (exercise.tests.length === 0)
    throw refuse("This exercise has no tests yet.");

  const where = {
    attachmentId: exercise.id,
    enrolledUserId: who.enrolledUserId,
  };
  const existing = await tx.submission.findFirst({
    where,
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      status: true,
      testRuns: {
        where: { trigger: HAND_IN },
        select: { status: true },
      },
    },
  });
  const earlier = existing?.testRuns ?? [];
  if (!isFinal) {
    if (earlier.some(({ status }) => OPEN.some((open) => open === status)))
      throw refuse("Your last hand-in is still being checked.");
    if (earlier.length >= (exercise.maxAttempts ?? MOST_HAND_INS))
      throw refuse("You have used all your hand-ins for this exercise.");
  }

  const data = { language, code };
  const submission = existing
    ? await tx.submission.update({
        where: { id: existing.id },
        data: {
          status: "SUBMITTED",
          submissionDate: new Date(),
          ...(earlier.length === 0 && { data }),
        },
        select: { id: true },
      })
    : await tx.submission.create({
        data: { ...where, status: "SUBMITTED", data },
        select: { id: true },
      });
  const run = await tx.submissionTestRun.create({
    data: {
      id,
      submissionId: submission.id,
      assignmentId: exercise.id,
      trigger: HAND_IN,
      status: "QUEUED",
      attempt: earlier.length + 1,
      triggeredByUserId: who.userId,
      outputSummary: data,
    },
  });
  const isFirst = earlier.length === 0;
  if (isFirst) {
    await tx.events.create({
      data: {
        eventCategory: "ASSIGNMENT_SUBMISSION",
        causedById: who.userId,
        eventCategoryDataId: submission.id,
      },
    });
  }
  return { run, isFirst, isRepeated: false };
}

export const handIn = (db: Db, input: HandIn) =>
  withLock(db, lockOf(input.exercise.id, input.enrolledUserId), (tx) =>
    createHandIn(tx, input),
  );

/**
 * Hands in what was saved last, for a student whose time is over. `null` when
 * nothing was written, or it is what they handed in last. Tell the runner about
 * `runId` after the transaction.
 */
export async function handInSaved(
  tx: Transaction,
  {
    exerciseId,
    ...who
  }: { exerciseId: string; userId: string; enrolledUserId: string },
): Promise<{ submissionId: string; runId: string } | null> {
  const [exercise, saved] = await Promise.all([
    loadExercise(tx, exerciseId),
    readSavedCode(tx, who.userId, exerciseId),
  ]);
  const language = saved?.language;
  const code = language && saved.codes[language];
  if (!language || !code?.trim()) return null;
  if (code.trim() === starterOf(exercise.exercise, language).trim())
    return null;

  const last = await tx.submissionTestRun.findFirst({
    where: {
      assignmentId: exerciseId,
      trigger: HAND_IN,
      submission: { enrolledUserId: who.enrolledUserId },
    },
    orderBy: { attempt: "desc" },
    select: { outputSummary: true, status: true },
  });
  const handedIn = handInSummarySchema.safeParse(last?.outputSummary).data;
  if (handedIn?.code === code && handedIn.language === language) return null;

  const { run } = await createHandIn(tx, {
    ...who,
    exercise,
    language,
    code,
    isFinal: true,
  });
  return { submissionId: run.submissionId, runId: run.id };
}

/** What a student has for an exercise so far. */
export async function bestOf(
  db: Pick<Db, "point" | "submissionTestRun"> | Transaction,
  submissionId: string,
): Promise<{ score: number; maxScore: number | null; waiting: boolean }> {
  const [point, open] = await Promise.all([
    db.point.findUnique({
      where: { submissionId_category: { submissionId, category: "TESTS" } },
      select: { score: true, maxScore: true },
    }),
    db.submissionTestRun.count({
      where: { submissionId, status: { in: OPEN } },
    }),
  ]);
  return {
    score: point?.score ?? 0,
    maxScore: point?.maxScore ?? null,
    waiting: open > 0,
  };
}

/** What the runner has to do for a hand-in, with every test. */
export async function runOfHandIn(
  db: Db,
  run: { assignmentId: string; outputSummary: unknown },
): Promise<CodeRun> {
  const { language, code } = handInSummarySchema.parse(run.outputSummary);
  const { exercise, tests } = await loadExercise(db, run.assignmentId);
  return buildRun(exercise, language, code, tests);
}

const codeOf = (outputSummary: unknown) => {
  const { language, code } = handInSummarySchema.parse(outputSummary);
  return { language, code };
};

/** Stores the answer of the runner. The best hand-in is the one that counts. */
export async function recordHandIn(
  db: Db,
  runId: string,
  result: Parameters<typeof toSummary>[1],
) {
  const found = await db.submissionTestRun.findUnique({
    where: { id: runId },
    select: {
      assignmentId: true,
      submission: { select: { enrolledUserId: true } },
    },
  });
  if (!found) return { ok: false as const };
  const { tests } = await loadExercise(db, found.assignmentId);

  return withLock(
    db,
    lockOf(found.assignmentId, found.submission.enrolledUserId),
    async (tx) => {
      const run = await tx.submissionTestRun.findUniqueOrThrow({
        where: { id: runId },
      });
      const repeated = { ok: true as const, runId, run: null };
      if (!OPEN.some((status) => status === run.status)) return repeated;

      const { language, code } = handInSummarySchema.parse(run.outputSummary);
      const completedAt = new Date();
      const isBroken = result.status === "RUNNER_ERROR";
      const summary = toSummary({ language, code }, result, tests);
      const counts = countPoints(summary.results);
      const isPassed = summary.results.every(({ passed }) => passed);
      await tx.submissionTestRun.update({
        where: { id: runId },
        data: {
          status: isBroken ? "ERROR" : isPassed ? "PASSED" : "FAILED",
          startedAt: run.startedAt ?? completedAt,
          completedAt,
          ...(isBroken
            ? { errorMessage: "The code could not be run." }
            : { ...counts, outputSummary: summary }),
        },
      });
      const done = { ok: true as const, runId, run };

      const { submissionId, assignmentId } = run;
      const key = {
        submissionId_category: { submissionId, category: "TESTS" as const },
      };
      const { testsChangedAt } = await readRecheck(tx, assignmentId);
      if (await hasOutdated(tx, submissionId, testsChangedAt)) {
        // Older ones still run again. Until then nobody loses points.
        const best = await tx.point.findUnique({
          where: key,
          select: { score: true },
        });
        if (isBroken || (best && best.score > counts.score)) return done;
      }
      const counted = await tx.submissionTestRun.findFirst({
        where: {
          submissionId,
          trigger: HAND_IN,
          status: { in: ["PASSED", "FAILED"] },
          ...(testsChangedAt && { completedAt: { gte: testsChangedAt } }),
        },
        orderBy: [{ score: "desc" }, { attempt: "desc" }],
        select: { id: true, score: true, maxScore: true, outputSummary: true },
      });
      if (!counted) return done;
      const { score, maxScore } = counted;
      const point = {
        score,
        maxScore,
        source: "tests",
        testRunId: counted.id,
      };
      await tx.point.upsert({
        where: key,
        create: { submissionId, category: "TESTS", ...point },
        update: point,
      });
      const review = { autoScore: score, maxScore, testRunId: counted.id };
      await tx.submissionReview.upsert({
        where: { submissionId },
        create: {
          submissionId,
          assignmentId,
          status: "AUTO_SCORED",
          ...review,
        },
        // Somebody may have looked at it since.
        update: review,
      });
      await tx.submission.update({
        where: { id: submissionId },
        data: { data: codeOf(counted.outputSummary) },
      });
      return done;
    },
  );
}
