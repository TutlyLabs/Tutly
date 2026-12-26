import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { InstalledLanguage } from "@tutly/utils/code-run";

import type { TRPCContext } from "../trpc";
import { enqueueAndForget } from "../jobs/enqueue";
import { runExerciseAgain } from "../jobs/run-exercise-again";
import { writeToStudents } from "../jobs/write-to-students";
import {
  requireAssignmentManageAccess,
  requireClassManageAccess,
  requireCourseManageAccess,
} from "../lib/authorization";
import { draftFilesSchema, saveDraft } from "../lib/drafts";
import { recordAct } from "../lib/engagement/record-act";
import { openExercise, requireTimeLeft } from "../lib/exercises/access";
import { buildRun } from "../lib/exercises/build-run";
import { handIn } from "../lib/exercises/hand-in";
import { handInsOf } from "../lib/exercises/hand-ins-of";
import {
  howItWent,
  openResults,
  readSimilar,
} from "../lib/exercises/how-it-went";
import { readPractice } from "../lib/exercises/practice";
import {
  countOutdated,
  readRecheck,
  setRunAgain,
} from "../lib/exercises/recheck";
import { HAND_IN } from "../lib/exercises/results";
import {
  draftKey,
  readSavedCode,
  toDraftFiles,
} from "../lib/exercises/saved-code";
import {
  listOwnExercises,
  loadExercise,
  saveExercise,
} from "../lib/exercises/store";
import {
  countBefore,
  listAttempts,
  readAround,
  RUN_FIELDS,
  showAttempt,
  showHandIn,
  toSolve,
} from "../lib/exercises/view";
import { idempotencyKeySchema, idempotentId } from "../lib/idempotency";
import { parseDueDate } from "../lib/india-time";
import { announce } from "../lib/notifications/announce";
import {
  enqueueTestRun,
  readCodeRun,
  readLanguages,
  startCodeRun,
} from "../lib/runner-client";
import { assignmentIdSchema, idSchema } from "../schemas/common";
import {
  codeSchema,
  languageSchema,
  ownExercisesSchema,
  previewExerciseSchema,
  saveExerciseSchema,
  tryExerciseSchema,
} from "../schemas/exercise";
import {
  createTRPCRouter,
  permissionProcedure,
  protectedProcedure,
} from "../trpc";

const byId = z.object({ id: assignmentIdSchema });
const written = byId.extend({ language: languageSchema, code: codeSchema });

const LANGUAGES_FOR_MS = 60_000;
let installed: { list: InstalledLanguage[]; readAt: number } | null = null;

/** Kept when the runner is away for a moment, so no page loses its languages. */
async function installedLanguages() {
  if (!installed || Date.now() - installed.readAt > LANGUAGES_FOR_MS) {
    const list = await readLanguages();
    if (list) installed = { list, readAt: Date.now() };
  }
  return installed?.list ?? [];
}

async function start(run: Parameters<typeof startCodeRun>[0], userId: string) {
  const started = await startCodeRun(run, userId);
  if (!started)
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "Code cannot be run at the moment. Try again in a minute.",
    });
  return { runId: started.id };
}

/** One own submission for each exercise. */
const submissionOf = (
  ctx: TRPCContext,
  exerciseId: string,
  enrolledUserId: string | undefined,
) =>
  enrolledUserId
    ? ctx.db.submission.findFirst({
        where: { attachmentId: exerciseId, enrolledUserId },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      })
    : null;

export const exercisesRouter = createTRPCRouter({
  /** What the runner can run today. */
  languages: protectedProcedure.query(installedLanguages),

  /** Everything the solving page needs, for students and for staff. */
  open: protectedProcedure.input(byId).query(async ({ ctx, input: { id } }) => {
    const access = await openExercise(ctx, id);
    const [exercise, saved, submission] = await Promise.all([
      loadExercise(ctx.db, id),
      readSavedCode(ctx.db, access.user.id, id),
      submissionOf(ctx, id, access.enrollment?.id),
    ]);
    const attempts = submission
      ? await listAttempts(ctx.db, submission.id)
      : [];
    return {
      // Other languages have the answer of an example in the text.
      ...toSolve(
        exercise,
        access.results === "none" && exercise.exercise.kind === "SQL",
      ),
      courseId: access.courseId,
      canEdit: access.isStaff,
      /** Not for staff outside the course, and not in a test. */
      canHandIn: access.enrollment !== null && !access.endsAt,
      endsAt: access.endsAt,
      results: access.results,
      saved,
      attempts: attempts.map((run) => showAttempt(run, access.results)),
    };
  }),

  /** Everything a teacher has put there to practise, by topic. */
  practice: protectedProcedure.query(({ ctx }) =>
    readPractice(ctx.db, ctx.session.user),
  ),

  /** For the line above the exercise. A test has a line of its own. */
  around: protectedProcedure
    .input(byId)
    .query(async ({ ctx, input: { id } }) => {
      const { user } = await openExercise(ctx, id);
      return readAround(ctx.db, id, user);
    }),

  /** Send back the `version` of the last answer as `basedOn`. */
  saveCode: protectedProcedure
    .input(
      byId.extend({
        language: languageSchema,
        codes: z.partialRecord(languageSchema, codeSchema),
        basedOn: z.number().int().positive().nullable(),
      }),
    )
    .mutation(async ({ ctx, input: { id, language, codes, basedOn } }) => {
      const access = await openExercise(ctx, id);
      requireTimeLeft(access);
      const { user, courseId } = access;
      const files = draftFilesSchema.safeParse(
        toDraftFiles({ language, codes }),
      );
      if (!files.success)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This is more code than can be saved.",
        });
      return saveDraft(ctx.db, {
        user,
        key: draftKey(id),
        assignment: { id, courseId },
        files: files.data,
        basedOn,
      });
    }),

  /** Runs the examples, or the student's own input. Nothing is kept. */
  run: protectedProcedure
    .input(written.extend({ input: codeSchema.optional() }))
    .mutation(async ({ ctx, input: { id, language, code, input } }) => {
      const { user, results } = await openExercise(ctx, id);
      const { exercise, tests } = await loadExercise(ctx.db, id);
      const toRun =
        input === undefined
          ? tests
              .filter(({ isHidden }) => !isHidden)
              // Without results the code only runs, nothing is compared.
              .map((test) =>
                results === "none" ? { ...test, expected: undefined } : test,
              )
          : [{ id: "own", input, isHidden: false }];
      return start(buildRun(exercise, language, code, toRun), user.id);
    }),

  /** `null` when the runner has forgotten the run: start it again. */
  runState: protectedProcedure
    .input(z.object({ runId: idSchema }))
    .query(({ ctx, input }) =>
      readCodeRun(input.runId, ctx.session.user.id, 10),
    ),

  handIn: protectedProcedure
    .input(written.extend({ idempotencyKey: idempotencyKeySchema }))
    .mutation(async ({ ctx, input }) => {
      const { id, language, code, idempotencyKey } = input;
      const access = await openExercise(ctx, id);
      requireTimeLeft(access);
      if (access.endsAt)
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "In a test the code in the editor counts when it ends.",
        });
      const { user, enrollment, results } = access;
      if (!enrollment)
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only students of this course can hand in.",
        });
      const { run, isFirst, isRepeated } = await handIn(ctx.db, {
        ...(idempotencyKey && {
          id: idempotentId(user.id, `exercise:${id}`, idempotencyKey),
        }),
        exercise: await loadExercise(ctx.db, id),
        userId: user.id,
        enrolledUserId: enrollment.id,
        language,
        code,
      });
      if (!isRepeated) void enqueueTestRun(run.id);
      if (isFirst)
        recordAct(ctx.db, {
          type: "submission.submitted",
          submissionId: run.submissionId,
        });
      return showAttempt(run, results);
    }),

  /** One hand-in, for its student and for whoever teaches them. */
  attempt: protectedProcedure
    .input(z.object({ attemptId: idSchema }))
    .query(async ({ ctx, input }) => {
      const run = await ctx.db.submissionTestRun.findUnique({
        where: { id: input.attemptId, trigger: HAND_IN },
        select: {
          ...RUN_FIELDS,
          outputSummary: true,
          assignmentId: true,
          submission: {
            select: {
              enrolledUser: {
                select: { username: true, mentorUsername: true },
              },
            },
          },
        },
      });
      const notFound = new TRPCError({
        code: "NOT_FOUND",
        message: "Hand-in not found",
      });
      if (!run) throw notFound;
      const access = await openExercise(ctx, run.assignmentId);
      const { username, mentorUsername } = run.submission.enrolledUser;
      const isOwn = username === access.user.username;
      const isTeacher =
        access.isStaff || mentorUsername === access.user.username;
      if (!isOwn && !isTeacher) throw notFound;

      const [exercise, ahead] = await Promise.all([
        loadExercise(ctx.db, run.assignmentId),
        run.status === "QUEUED" ? countBefore(ctx.db, run.createdAt) : null,
      ]);
      const shown = isTeacher && !isOwn ? "all" : access.results;
      return { ...showHandIn(run, exercise, shown), ahead };
    }),

  /** Every student with their result, and what most fail at. */
  howItWent: protectedProcedure
    .input(byId)
    .query(async ({ ctx, input: { id } }) => {
      const access = await openResults(ctx, id);
      return howItWent(ctx.db, await loadExercise(ctx.db, id), access);
    }),

  /** Hand-ins that are more alike than chance explains. */
  similar: protectedProcedure
    .input(byId)
    .query(async ({ ctx, input: { id } }) => {
      const access = await openResults(ctx, id);
      return readSimilar(ctx.db, await loadExercise(ctx.db, id), access);
    }),

  /** Everything one student has handed in, and every test with its input. */
  handInsOf: protectedProcedure
    .input(byId.extend({ username: z.string() }))
    .query(async ({ ctx, input: { id, username } }) => {
      const { scope } = await openResults(ctx, id);
      const exercise = await loadExercise(ctx.db, id);
      return handInsOf(ctx.db, exercise, { ...scope, username });
    }),

  /** After tests have changed. The new points replace the ones of before. */
  runAgain: protectedProcedure
    .input(byId)
    .mutation(async ({ ctx, input: { id } }) => {
      await requireAssignmentManageAccess(ctx, id);
      const recheck = await readRecheck(ctx.db, id);
      const { count } = await countOutdated(ctx.db, id, recheck);
      if (count === 0 || recheck.runAgainAt) return { count };
      const startedAt = new Date();
      await setRunAgain(ctx.db, id, startedAt);
      await enqueueAndForget(runExerciseAgain, {
        exerciseId: id,
        startedAt: startedAt.toISOString(),
        look: 1,
      });
      return { count };
    }),

  /** One message each to everybody who has handed in nothing yet. */
  writeToMissing: protectedProcedure
    .input(
      byId.extend({
        text: z.string().trim().min(1).max(4000),
        idempotencyKey: idempotencyKeySchema.unwrap(),
      }),
    )
    .mutation(async ({ ctx, input: { id, text, idempotencyKey: key } }) => {
      const { user, scope } = await openResults(ctx, id);
      await enqueueAndForget(
        writeToStudents,
        { ...scope, exerciseId: id, senderId: user.id, text, key },
        { key: JSON.stringify([user.id, key]) },
      );
    }),

  /** With the solution and every test, for whoever may change it. */
  forEditing: protectedProcedure
    .input(byId)
    .query(async ({ ctx, input: { id } }) => {
      await requireAssignmentManageAccess(ctx, id);
      const [exercise, handedIn] = await Promise.all([
        loadExercise(ctx.db, id),
        ctx.db.submission.count({
          where: { attachmentId: id, status: "SUBMITTED" },
        }),
      ]);
      return { ...exercise, handedIn };
    }),

  save: permissionProcedure("assignment", "create")
    .input(saveExerciseSchema)
    .mutation(async ({ ctx, input }) => {
      await requireCourseManageAccess(ctx, input.courseId);
      if (input.classId) {
        const { courseId } = await requireClassManageAccess(ctx, input.classId);
        if (courseId !== input.courseId)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "The class belongs to another course.",
          });
      }
      if (input.id) {
        await requireAssignmentManageAccess(ctx, input.id);
        await loadExercise(ctx.db, input.id);
      }
      if (input.copyOf) await requireAssignmentManageAccess(ctx, input.copyOf);
      const saved = await ctx.db.$transaction(
        (tx) =>
          saveExercise(tx, {
            ...input,
            dueDate: input.dueDate && parseDueDate(input.dueDate),
          }),
        { timeout: 30_000 },
      );
      if (!input.id && !input.isOnlyPractice)
        announce(ctx.db, {
          type: "ASSIGNMENT_CREATED",
          objectId: saved.id,
          courseId: input.courseId,
          causedById: ctx.session.user.id,
        });
      return { id: saved.id };
    }),

  /** What a student will find, for an exercise that is still being written. */
  preview: permissionProcedure("assignment", "create")
    .input(previewExerciseSchema)
    .mutation(async ({ ctx, input }) => {
      const { courseId, tests, ...about } = input;
      await requireCourseManageAccess(ctx, courseId);
      return {
        ...toSolve({
          ...about,
          id: "preview",
          detailsJson: about.detailsJson ?? null,
          dueDate: null,
          updatedAt: new Date(),
          courseId,
          classId: null,
          isOnlyPractice: false,
          originId: "preview",
          tests: tests.map((test, index) => ({ ...test, id: String(index) })),
        }),
        canEdit: true,
        canHandIn: true,
        endsAt: null,
        results: "all" as const,
        saved: null,
        attempts: [],
      };
    }),

  /** For using one again. */
  own: permissionProcedure("assignment", "create")
    .input(ownExercisesSchema)
    .query(({ ctx, input: { search } }) =>
      listOwnExercises(ctx.db, ctx.session.user.id, search),
    ),

  /** Runs code against tests that are still being written. */
  tryOut: permissionProcedure("assignment", "create")
    .input(tryExerciseSchema)
    .mutation(async ({ ctx, input }) => {
      await requireCourseManageAccess(ctx, input.courseId);
      const { exercise, language, code, tests, fillIn } = input;
      const run = buildRun(
        exercise,
        language,
        code,
        tests.map((test, index) => ({
          id: String(index),
          input: test.input,
          // Their own tests: nothing to hide from the teacher.
          isHidden: false,
          ...(!fillIn && { expected: test.expected }),
        })),
      );
      return start(run, ctx.session.user.id);
    }),
});
