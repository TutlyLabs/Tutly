import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";
import type { Language } from "@tutly/utils/code-run";
import { limitsFor } from "@tutly/utils/code-run";
import { withoutRows } from "@tutly/utils/code-sql";

import type { OpenedExercise } from "./access";
import type { LoadedExercise } from "./store";
import { starterOf } from "./build-run";
import { readPractice } from "./practice";
import { HAND_IN, handInSummarySchema, showTests } from "./results";

/**
 * What everyone who solves the exercise gets, staff as well. The solution, the
 * hidden tests and their hints stay here.
 */
export function toSolve(
  { exercise, tests, ...about }: LoadedExercise,
  hidesAnswers = false,
) {
  const { kind, languages, signature, compare, topics, difficulty } = exercise;
  const forEach = <T>(value: (language: Language) => T) =>
    Object.fromEntries(
      languages.map((language) => [language, value(language)]),
    ) as Partial<Record<Language, T>>;
  return {
    ...about,
    kind,
    languages,
    /** Of the solution, for a student who has not chosen one yet. */
    usualLanguage: exercise.solution?.language ?? null,
    signature,
    compare,
    topics,
    difficulty,
    readWith: exercise.readWith,
    starters: forEach((language) => starterOf(exercise, language)),
    limits: forEach((language) =>
      limitsFor(language, {
        seconds: exercise.seconds ?? undefined,
        memoryMb: exercise.memoryMb ?? undefined,
      }),
    ),
    examples: tests.flatMap(
      ({ id, input, expected, isHidden, points, hint }, i) =>
        isHidden
          ? []
          : [
              {
                id,
                number: i + 1,
                input,
                expected: hidesAnswers ? undefined : expected,
                points,
                note: hint,
              },
            ],
    ),
    /** Of the first test for SQL, and empty when nobody may see a test. */
    tables:
      kind === "SQL"
        ? (tests.find(({ isHidden }) => !isHidden)?.input ??
          withoutRows(tests[0]?.input ?? ""))
        : null,
    hiddenTests: tests.filter(({ isHidden }) => isHidden).length,
    points: tests.reduce((sum, { points }) => sum + points, 0),
  };
}

type State = "WAITING" | "CHECKING" | "DONE" | "NOT_RUN";
const STATES: Record<string, State> = {
  QUEUED: "WAITING",
  RUNNING: "CHECKING",
  PASSED: "DONE",
  FAILED: "DONE",
};

interface RunRow {
  id: string;
  attempt: number;
  status: string;
  createdAt: Date;
  visiblePassed: number;
  visibleTotal: number;
  hiddenPassed: number;
  hiddenTotal: number;
  score: number;
  maxScore: number;
}

export const RUN_FIELDS = {
  id: true,
  attempt: true,
  status: true,
  createdAt: true,
  visiblePassed: true,
  visibleTotal: true,
  hiddenPassed: true,
  hiddenTotal: true,
  score: true,
  maxScore: true,
} as const;

/** One line in the list of hand-ins, with as much as the viewer may know. */
export function showAttempt(run: RunRow, shown: OpenedExercise["results"]) {
  const state = STATES[run.status] ?? "NOT_RUN";
  const isAll = shown === "all";
  return {
    id: run.id,
    number: run.attempt,
    handedInAt: run.createdAt,
    state,
    result:
      state !== "DONE" || shown === "none"
        ? null
        : {
            passed: run.visiblePassed + (isAll ? run.hiddenPassed : 0),
            total: run.visibleTotal + (isAll ? run.hiddenTotal : 0),
            score: isAll ? run.score : null,
            maxScore: isAll ? run.maxScore : null,
          },
  };
}

export const listAttempts = (db: Db, submissionId: string) =>
  db.submissionTestRun.findMany({
    where: { submissionId, trigger: HAND_IN },
    orderBy: { attempt: "desc" },
    select: RUN_FIELDS,
  });

/** How many hand-ins the runner takes before this one. */
export const countBefore = (db: Db, createdAt: Date) =>
  db.submissionTestRun.count({
    where: {
      status: { in: ["QUEUED", "RUNNING"] },
      createdAt: { lt: createdAt },
    },
  });

/** One hand-in with its code and tests. */
export function showHandIn(
  run: RunRow & { outputSummary: unknown },
  { tests }: LoadedExercise,
  shown: OpenedExercise["results"],
) {
  const summary = handInSummarySchema.parse(run.outputSummary);
  const attempt = showAttempt(run, shown);
  const hints = new Map(tests.map(({ id, hint }) => [id, hint]));
  const isDone = attempt.state === "DONE";
  return {
    ...attempt,
    language: summary.language,
    code: summary.code,
    compile: shown === "none" ? null : (summary.compile ?? null),
    tests: isDone ? showTests(summary, hints, shown) : null,
  };
}

/**
 * The other exercises of the class, or of the topic for practice, and where to
 * ask.
 */
export async function readAround(
  db: Db,
  id: string,
  user: Pick<SessionUser, "id" | "username" | "role">,
) {
  const {
    class: cls,
    course,
    attachmentType,
  } = await db.attachment.findUniqueOrThrow({
    where: { id },
    select: {
      attachmentType: true,
      class: { select: { id: true, title: true, courseId: true } },
      course: { select: { id: true, title: true } },
    },
  });
  const courseId = course?.id ?? cls?.courseId ?? null;
  const [exercises, group] = await Promise.all([
    cls
      ? db.attachment.findMany({
          where: {
            classId: cls.id,
            submissionMode: "CODE",
            attachmentType: "ASSIGNMENT",
            partOfId: null,
          },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: {
            id: true,
            title: true,
            submissions: {
              where: { enrolledUser: { username: user.username } },
              select: {
                points: {
                  where: { category: "TESTS" },
                  select: { score: true, maxScore: true },
                },
              },
            },
          },
        })
      : [],
    courseId
      ? db.groupMember.findFirst({
          where: { userId: user.id, group: { courseId, type: "COURSE" } },
          select: { groupId: true },
        })
      : null,
  ]);
  const place = {
    courseId,
    courseTitle: course?.title ?? null,
    class: cls && { id: cls.id, title: cls.title },
    chatId: group?.groupId ?? null,
  };
  if (attachmentType === "PRACTICE") {
    const { exercises: all } = await readPractice(db, user);
    const topicOf = ({ topics }: (typeof all)[number]) => topics[0] ?? null;
    const own = all.find((one) => one.id === id);
    const topic = own ? topicOf(own) : null;
    return {
      ...place,
      isPractice: true,
      topic,
      exercises: all
        .filter(
          (one) => topicOf(one) === topic && one.course.id === own?.course.id,
        )
        .map(({ id, title, isSolved }) => ({ id, title, isSolved })),
    };
  }
  return {
    ...place,
    isPractice: false,
    topic: null,
    exercises: exercises.map(({ submissions, ...exercise }) => ({
      ...exercise,
      isSolved: submissions.some(({ points }) =>
        points.some(({ score, maxScore }) => score === maxScore),
      ),
    })),
  };
}
