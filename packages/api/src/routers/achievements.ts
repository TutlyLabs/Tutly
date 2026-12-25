import { z } from "zod";

import {
  courseProcedure,
  memberProcedure,
  notBuilt,
} from "../lib/engagement/procedures";
import {
  idSchema,
  submissionIdSchema,
  usernameSchema,
} from "../schemas/common";
import { okSchema } from "../schemas/engagement";
import { createTRPCRouter, publicProcedure } from "../trpc";

const BADGES = "engagement.badges";
const PINS = "engagement.profilePins";
const CERTIFICATES = "engagement.certificates";

const pinSchema = z.object({
  submissionId: submissionIdSchema,
  title: z.string().trim().max(120).nullable(),
  note: z.string().trim().max(500).nullable(),
});

const ruleSchema = z.object({
  attendancePercent: z.number().int().min(0).max(100).nullable(),
  assignmentsPercent: z.number().int().min(0).max(100).nullable(),
  marksPercent: z.number().int().min(0).max(100).nullable(),
});

const certificateSchema = z.object({
  number: z.string(),
  studentName: z.string(),
  courseTitle: z.string(),
  organizationName: z.string().nullable(),
  startedOn: z.date().nullable(),
  completedOn: z.date().nullable(),
  issuedAt: z.date(),
  status: z.enum(["VALID", "WITHDRAWN", "REPLACED"]),
  replacedByNumber: z.string().nullable(),
});

export const achievementsRouter = createTRPCRouter({
  level: memberProcedure("achievement", "read", BADGES)
    .output(
      z.object({
        level: z.number().int(),
        points: z.number().int(),
        nextLevelAt: z.number().int().nullable(),
      }),
    )
    .query(notBuilt),

  badges: memberProcedure("achievement", "read", BADGES)
    .output(
      z.array(
        z.object({
          key: z.string(),
          earnedAt: z.date().nullable(),
          isNew: z.boolean(),
          /** 0 to 1, for the badges closest to being earned. */
          progress: z.number().min(0).max(1).nullable(),
        }),
      ),
    )
    .query(notBuilt),

  markBadgesSeen: memberProcedure("achievement", "update", BADGES)
    .output(okSchema)
    .mutation(notBuilt),

  pins: memberProcedure("achievement", "read", PINS)
    .output(z.array(pinSchema))
    .query(notBuilt),

  /** Replaces the whole list, in this order. */
  setPins: memberProcedure("achievement", "update", PINS)
    .input(z.object({ pins: z.array(pinSchema).max(6) }))
    .output(z.array(pinSchema))
    .mutation(notBuilt),

  certificateProgress: courseProcedure("certificate", "read", CERTIFICATES)
    .output(
      z
        .object({
          rule: ruleSchema,
          current: ruleSchema,
          certificate: certificateSchema.nullable(),
        })
        .nullable(),
    )
    .query(notBuilt),

  /** Creates a new version; students already enrolled keep theirs. */
  setCertificateRule: courseProcedure(
    "certificate",
    "configure",
    CERTIFICATES,
    "manage",
  )
    .input(ruleSchema)
    .output(okSchema)
    .mutation(notBuilt),

  /** With `replaces`, corrects a name and points the old number to the new. */
  issueCertificate: courseProcedure(
    "certificate",
    "issue",
    CERTIFICATES,
    "manage",
  )
    .input(
      z.object({ username: usernameSchema, replaces: idSchema.optional() }),
    )
    .output(certificateSchema)
    .mutation(notBuilt),

  withdrawCertificate: courseProcedure(
    "certificate",
    "issue",
    CERTIFICATES,
    "manage",
  )
    .input(
      z.object({ number: idSchema, reason: z.string().trim().min(5).max(300) }),
    )
    .output(okSchema)
    .mutation(notBuilt),

  /** The public check page. Needs no account and stays on after switching off. */
  checkCertificate: publicProcedure
    .input(z.object({ number: z.string().trim().min(6).max(40) }))
    .output(certificateSchema.nullable())
    .query(notBuilt),
});
