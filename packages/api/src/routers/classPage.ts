import { z } from "zod";

import {
  ClassType,
  LiveProvider,
  SubmissionReviewStatus,
  VideoStatus,
  VideoType,
} from "@tutly/db/browser";

import {
  classProcedure,
  courseProcedure,
  notBuilt,
} from "../lib/engagement/procedures";
import { chapterSchema, daySchema, okSchema } from "../schemas/engagement";
import { createTRPCRouter } from "../trpc";

const watchedSchema = z.object({
  positionSec: z.number().int(),
  watchedSec: z.number().int(),
  durationSec: z.number().int().nullable(),
  completedAt: z.date().nullable(),
});

const attendanceSchema = z.enum(["PRESENT", "ABSENT", "NOT_MARKED"]);

export const classPageRouter = createTRPCRouter({
  /** Everything the page needs. Submissions and attendance are the caller's. */
  get: classProcedure("class", "read", "engagement.classPage")
    .output(
      z.object({
        id: z.string(),
        title: z.string(),
        courseId: z.string(),
        courseTitle: z.string(),
        type: z.enum(ClassType),
        day: daySchema,
        startsAt: z.date().nullable(),
        endsAt: z.date().nullable(),
        stage: z.enum([
          "UPCOMING",
          "LIVE",
          "ENDED_WITHOUT_RECORDING",
          "PROCESSING",
          "FAILED",
          "RECORDING",
          "NO_VIDEO",
        ]),
        meeting: z
          .object({
            provider: z.enum(LiveProvider).nullable(),
            url: z.string().nullable(),
            meetingId: z.string().nullable(),
            passcode: z.string().nullable(),
          })
          .nullable(),
        video: z
          .object({
            id: z.string(),
            type: z.enum(VideoType),
            status: z.enum(VideoStatus),
            url: z.string().nullable(),
            thumbnailUrl: z.string().nullable(),
            captionsUrl: z.string().nullable(),
            durationSec: z.number().int().nullable(),
            /** False for embeds that never report a position. */
            canResume: z.boolean(),
            chapters: z.array(chapterSchema),
          })
          .nullable(),
        progress: watchedSchema.nullable(),
        attendance: z.object({
          state: attendanceSchema,
          minutes: z.number().int().nullable(),
        }),
        work: z.array(
          z.object({
            id: z.string(),
            title: z.string(),
            link: z.string().nullable(),
            isAssignment: z.boolean(),
            dueDate: z.date().nullable(),
            submission: z
              .object({
                id: z.string(),
                submittedAt: z.date(),
                review: z.enum(SubmissionReviewStatus).nullable(),
                score: z.number().nullable(),
                maxScore: z.number().nullable(),
              })
              .nullable(),
          }),
        ),
        nextClass: z
          .object({ id: z.string(), title: z.string(), day: daySchema })
          .nullable(),
      }),
    )
    .query(notBuilt),

  /** The course's classes with the caller's own marks. */
  list: courseProcedure("class", "list", "engagement.classPage")
    .output(
      z.array(
        z.object({
          id: z.string(),
          title: z.string(),
          day: daySchema,
          type: z.enum(ClassType),
          folder: z.object({ id: z.string(), title: z.string() }).nullable(),
          attendance: attendanceSchema,
          progress: watchedSchema.nullable(),
        }),
      ),
    )
    .query(notBuilt),

  attendanceSoFar: courseProcedure(
    "attendance",
    "read",
    "engagement.attendanceSummary",
  )
    .output(
      z.object({
        attended: z.number().int(),
        /** Classes with attendance uploaded since the student joined. */
        counted: z.number().int(),
        caughtUp: z.number().int(),
        percent: z.number().nullable(),
        target: z.number().int().nullable(),
        /** Classes that can still be missed; negative: to attend in a row. */
        spare: z.number().int().nullable(),
        notMarked: z.array(
          z.object({
            classId: z.string(),
            title: z.string(),
            day: daySchema,
          }),
        ),
      }),
    )
    .query(notBuilt),

  setChapters: classProcedure(
    "class",
    "update",
    "engagement.chapters",
    "manage",
  )
    .input(z.object({ chapters: z.array(chapterSchema).max(100) }))
    .output(okSchema)
    .mutation(notBuilt),
});
