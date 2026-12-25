import { z } from "zod";

import { MentorContactStatus } from "@tutly/db/browser";

import {
  courseProcedure,
  memberProcedure,
  notBuilt,
} from "../lib/engagement/procedures";
import { idSchema } from "../schemas/common";
import { daySchema, okSchema, personSchema } from "../schemas/engagement";
import { createTRPCRouter } from "../trpc";

const DESK = "engagement.mentorDesk";

const reasonSchema = z.object({
  kind: z.enum([
    "MISSED_CLASSES",
    "NO_SUBMISSION",
    "UNFINISHED_RECORDINGS",
    "QUESTION_WAITING",
    "AWAY",
  ]),
  /** Classes, days, recordings or hours, depending on the kind. */
  count: z.number().int(),
});

export const mentorDeskRouter = createTRPCRouter({
  /** The caller's own students who could use a hand, most urgent first. */
  list: memberProcedure("mentorDesk", "read", DESK)
    .output(
      z.object({
        items: z
          .array(
            z.object({
              id: z.string(),
              student: personSchema,
              courseId: z.string().nullable(),
              reasons: z.array(reasonSchema).min(1),
              status: z.enum(MentorContactStatus),
              openedDay: daySchema,
              openingLine: z.string(),
            }),
          )
          .max(8),
        isWholeGroupQuiet: z.boolean(),
      }),
    )
    .query(notBuilt),

  update: memberProcedure("mentorDesk", "update", DESK)
    .input(
      z.object({
        id: idSchema,
        status: z.enum(["CONTACTED", "SNOOZED", "DO_NOT_CONTACT"]),
        note: z.string().max(500).optional(),
      }),
    )
    .output(okSchema)
    .mutation(notBuilt),

  /** What the caller's mentor can see about them. */
  aboutMe: memberProcedure("engagement", "read", DESK)
    .output(
      z.array(
        z.object({
          mentor: personSchema,
          courseId: z.string().nullable(),
          reasons: z.array(reasonSchema),
        }),
      ),
    )
    .query(notBuilt),

  courseHealth: courseProcedure(
    "courseHealth",
    "read",
    "engagement.courseHealth",
    "manage",
  )
    .output(
      z.object({
        asOf: daySchema,
        weeks: z.array(
          z.object({
            weekKey: daySchema,
            attendancePercent: z.number().nullable(),
            submissions: z.number().int(),
          }),
        ),
        /** `null` with too few answers to tell. */
        hardestTopics: z
          .array(z.object({ topic: z.string(), correctPercent: z.number() }))
          .max(3)
          .nullable(),
        openQuestions: z.number().int(),
        questionDaysLeft: z.number().int(),
        attendanceMissing: z.array(
          z.object({ classId: z.string(), title: z.string() }),
        ),
      }),
    )
    .query(notBuilt),
});
