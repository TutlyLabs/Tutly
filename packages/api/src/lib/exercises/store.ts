import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";

import type {
  Exercise,
  ExerciseTest,
  SaveExercise,
} from "../../schemas/exercise";
import type { Transaction } from "../idempotency";
import type { Recheck } from "./recheck";
import { exerciseSchema, storedTestSchema } from "../../schemas/exercise";
import { changesResults, originOf, readRecheck } from "./recheck";
import { HAND_IN } from "./results";

type Reader = Pick<Db, "attachment"> | Transaction;

const notFound = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Exercise not found" });

export type StoredTest = Required<ExerciseTest>;

/** With the solution and the hidden tests: never send this to a student. */
export async function loadExercise(db: Reader, id: string) {
  const row = await db.attachment.findUnique({
    where: { id, submissionMode: "CODE" },
    select: {
      id: true,
      title: true,
      details: true,
      detailsJson: true,
      dueDate: true,
      updatedAt: true,
      maxSubmissions: true,
      courseId: true,
      classId: true,
      attachmentType: true,
      workspaceConfig: { select: { exercise: true } },
      testCases: {
        select: { id: true, visibility: true, points: true, metadata: true },
      },
    },
  });
  if (!row) throw notFound();
  const {
    workspaceConfig,
    testCases,
    maxSubmissions,
    attachmentType,
    ...about
  } = row;
  const exercise = exerciseSchema.safeParse(workspaceConfig?.exercise);
  if (!exercise.success) throw notFound();

  const tests = testCases
    .flatMap(({ metadata, ...test }) => {
      const stored = storedTestSchema.safeParse(metadata);
      return stored.success ? [{ ...test, ...stored.data }] : [];
    })
    .sort((a, b) => a.position - b.position)
    .map(
      ({ id, visibility, points, input, expected, hint }): StoredTest => ({
        id,
        input,
        expected,
        isHidden: visibility === "HIDDEN",
        points,
        hint,
      }),
    );
  return {
    ...about,
    maxAttempts: maxSubmissions,
    /** What it was copied from first, or itself. */
    originId: originOf(workspaceConfig?.exercise, id),
    isOnlyPractice: attachmentType === "PRACTICE",
    exercise: exercise.data,
    tests,
  };
}
export type LoadedExercise = Awaited<ReturnType<typeof loadExercise>>;

const rowOf = (test: ExerciseTest, position: number) => ({
  title: `Test ${position + 1}`,
  visibility: test.isHidden ? ("HIDDEN" as const) : ("VISIBLE" as const),
  points: test.points,
  command: "",
  metadata: {
    position,
    input: test.input,
    expected: test.expected,
    hint: test.hint,
  } satisfies Prisma.InputJsonObject,
});

/** Tests that stay keep their id, so earlier results keep their test. */
async function saveTests(
  tx: Transaction,
  assignmentId: string,
  tests: ExerciseTest[],
) {
  const existing = await tx.assignmentTestCase.findMany({
    where: { assignmentId },
    select: { id: true },
  });
  const known = new Set(existing.map(({ id }) => id));
  const kept = tests.flatMap(({ id }) => (id && known.has(id) ? [id] : []));
  await tx.assignmentTestCase.deleteMany({
    where: { assignmentId, id: { notIn: kept } },
  });
  const seen = new Set<string>();
  for (const [position, test] of tests.entries()) {
    const data = rowOf(test, position);
    if (test.id && known.has(test.id) && !seen.has(test.id)) {
      seen.add(test.id);
      await tx.assignmentTestCase.update({ where: { id: test.id }, data });
    } else {
      await tx.assignmentTestCase.create({ data: { ...data, assignmentId } });
    }
  }
}

/** Whoever calls this has checked that the user may write to the course. */
export async function saveExercise(
  tx: Transaction,
  {
    id,
    tests,
    exercise,
    maxAttempts,
    detailsJson,
    isOnlyPractice,
    copyOf,
    ...about
  }: SaveExercise,
) {
  const data = {
    ...about,
    detailsJson: (detailsJson ?? Prisma.DbNull) as Prisma.InputJsonValue,
    maxSubmissions: maxAttempts,
    attachmentType: isOnlyPractice
      ? ("PRACTICE" as const)
      : ("ASSIGNMENT" as const),
    submissionMode: "CODE" as const,
  };
  const stored = {
    ...exercise,
    isPractice: exercise.isPractice || isOnlyPractice,
  };
  const before = id ? await loadExercise(tx, id) : null;
  const recheck = before
    ? await recheckAfter(tx, before, { exercise, tests, isOnlyPractice })
    : null;
  const source = copyOf && !before ? await loadExercise(tx, copyOf) : before;
  const saved = id
    ? await tx.attachment.update({ where: { id }, data })
    : await tx.attachment.create({ data });
  await writeConfig(tx, saved.id, stored, source?.originId, recheck);
  await saveTests(tx, saved.id, tests);
  return saved;
}

/** Older hand-ins keep their points until somebody runs them again. */
async function recheckAfter(
  tx: Transaction,
  before: LoadedExercise,
  changed: Pick<SaveExercise, "exercise" | "tests" | "isOnlyPractice">,
): Promise<Recheck> {
  const [recheck, handIns] = await Promise.all([
    readRecheck(tx, before.id),
    tx.submissionTestRun.count({
      where: { assignmentId: before.id, trigger: HAND_IN },
    }),
  ]);
  if (handIns > 0 && changed.isOnlyPractice && !before.isOnlyPractice)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "Students have handed this in, so it stays an assignment. It can be there for practice as well.",
    });
  return handIns > 0 && changesResults(before, changed)
    ? { testsChangedAt: new Date(), runAgainAt: null }
    : recheck;
}

function writeConfig(
  tx: Transaction,
  assignmentId: string,
  exercise: Exercise,
  originId: string = assignmentId,
  recheck: Recheck | null = null,
) {
  const stored = {
    ...exercise,
    originId,
    testsChangedAt: recheck?.testsChangedAt?.toISOString() ?? null,
    runAgainAt: recheck?.runAgainAt?.toISOString() ?? null,
  };
  return tx.assignmentConfig.upsert({
    where: { assignmentId },
    create: { assignmentId, exercise: stored },
    update: { exercise: stored },
  });
}

/** Text, tests, limits, starter code and solution, without any hand-in. */
export async function copyExercise(
  tx: Transaction,
  exerciseId: string,
  /** Where the copy belongs. */
  target: Partial<Prisma.AttachmentUncheckedCreateInput>,
): Promise<{ id: string }> {
  const { tests, exercise, maxAttempts, isOnlyPractice, originId, ...about } =
    await loadExercise(tx, exerciseId);
  const copy = await tx.attachment.create({
    data: {
      ...about,
      id: undefined,
      detailsJson: about.detailsJson ?? Prisma.DbNull,
      maxSubmissions: maxAttempts,
      attachmentType: isOnlyPractice ? "PRACTICE" : "ASSIGNMENT",
      submissionMode: "CODE",
      courseId: null,
      classId: null,
      dueDate: null,
      ...target,
    },
    select: { id: true },
  });
  await writeConfig(tx, copy.id, exercise, originId);
  await tx.assignmentTestCase.createMany({
    data: tests.map((test, position) => ({
      ...rowOf(test, position),
      assignmentId: copy.id,
    })),
  });
  return copy;
}

const MOST_OWN = 60;

/** Everything the teacher has written, in whichever course, newest first. */
export async function listOwnExercises(
  db: Pick<Db, "attachment">,
  userId: string,
  search: string,
) {
  const rows = await db.attachment.findMany({
    where: {
      submissionMode: "CODE",
      attachmentType: { in: ["ASSIGNMENT", "PRACTICE"] },
      partOfId: null,
      course: {
        OR: [
          { createdById: userId },
          { courseAdmins: { some: { id: userId } } },
        ],
      },
      ...(search && {
        title: { contains: search, mode: "insensitive" as const },
      }),
    },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: MOST_OWN,
    select: {
      id: true,
      title: true,
      createdAt: true,
      course: { select: { id: true, title: true } },
      class: { select: { title: true } },
      workspaceConfig: { select: { exercise: true } },
      _count: { select: { testCases: true } },
    },
  });
  return rows.flatMap(({ workspaceConfig, _count, course, ...row }) => {
    const exercise = exerciseSchema.safeParse(workspaceConfig?.exercise);
    if (!exercise.success || !course) return [];
    const { kind, topics, difficulty, languages } = exercise.data;
    return [
      {
        ...row,
        course,
        class: row.class?.title ?? null,
        tests: _count.testCases,
        kind,
        topics,
        difficulty,
        languages,
      },
    ];
  });
}
