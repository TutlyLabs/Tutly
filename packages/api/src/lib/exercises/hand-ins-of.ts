import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";

import type { LoadedExercise } from "./store";
import { listAttempts, showAttempt, toSolve } from "./view";

/** The exercise as its teacher may see it, with the input of every test. */
function toReview(exercise: LoadedExercise) {
  const shown = toSolve({
    ...exercise,
    tests: exercise.tests.map((test) => ({ ...test, isHidden: false })),
  });
  return {
    ...shown,
    examples: shown.examples.map((test) => ({
      ...test,
      isHidden: exercise.tests[test.number - 1]!.isHidden,
    })),
  };
}

/** The hand-ins of one student. Whoever calls this has checked the access. */
export async function handInsOf(
  db: Db,
  exercise: LoadedExercise,
  scope: { courseId: string; mentorUsername?: string; username: string },
) {
  const enrollments = await db.enrolledUsers.findMany({
    where: { ...scope, user: { role: "STUDENT" } },
    select: {
      user: { select: { id: true, username: true, name: true, image: true } },
      submission: {
        where: { attachmentId: exercise.id },
        select: {
          id: true,
          points: { where: { category: "TESTS" }, select: { testRunId: true } },
        },
      },
    },
  });
  const [enrollment] = enrollments;
  if (!enrollment)
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "This student is not in the course.",
    });
  const submission = enrollments.flatMap((one) => one.submission)[0];
  const attempts = submission ? await listAttempts(db, submission.id) : [];
  return {
    person: enrollment.user,
    exercise: toReview(exercise),
    attempts: attempts.map((run) => showAttempt(run, "all")),
    countedId: submission?.points[0]?.testRunId ?? null,
  };
}
