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
import {
  cursorInput,
  nextCursorSchema,
  okSchema,
  personSchema,
} from "../schemas/engagement";
import { createTRPCRouter, publicProcedure } from "../trpc";

const BADGES = "engagement.badges";
const PINS = "engagement.profilePins";
const CERTIFICATES = "engagement.certificates";

/** `scopeKey` is empty for a badge a student can have only once. */
const badgeRef = z.object({ key: idSchema, scopeKey: z.string().default("") });

const badgeSchema = z.object({
  key: z.string(),
  scopeKey: z.string(),
  courseTitle: z.string().nullable(),
  count: z.number().int(),
  /** 0 while the badge is not earned. */
  step: z.number().int(),
  nextStepAt: z.number().int().nullable(),
  earnedAt: z.date().nullable(),
  isNew: z.boolean(),
  /** As counted on the day it was earned. */
  rarity: z
    .object({ holders: z.number().int(), eligible: z.number().int() })
    .nullable(),
  position: z.number().int().nullable(),
  isBackPublic: z.boolean(),
});

const evidenceSchema = z.object({
  id: z.string(),
  at: z.date(),
  facts: z.record(z.string(), z.string()),
  sentence: z.string().nullable(),
  givenBy: z.string().nullable(),
  fromPast: z.boolean(),
  takenBackReason: z.string().nullable(),
});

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
      z.object({
        items: z.array(badgeSchema),
        /** Hidden badges the student has not found. */
        hidden: z.number().int(),
      }),
    )
    .query(notBuilt),

  /** The back of one badge, newest first. */
  badge: memberProcedure("achievement", "read", BADGES)
    .input(badgeRef)
    .output(badgeSchema.extend({ evidence: z.array(evidenceSchema) }))
    .query(notBuilt),

  /** Badges shown on the profile, in this order. */
  chooseBadges: memberProcedure("achievement", "update", BADGES)
    .input(
      z.object({
        badges: z
          .array(badgeRef.extend({ isBackPublic: z.boolean().default(false) }))
          .max(6),
      }),
    )
    .output(okSchema)
    .mutation(notBuilt),

  /** What to celebrate next; at most one a day, the rest wait. */
  nextMoment: memberProcedure("achievement", "read", BADGES)
    .output(
      z
        .object({
          kind: z.enum(["BADGE", "LEVEL", "LOOK"]),
          size: z.enum(["SMALL", "MEDIUM", "LARGE"]),
          key: z.string(),
          scopeKey: z.string(),
          step: z.number().int(),
          waiting: z.number().int(),
        })
        .nullable(),
    )
    .query(notBuilt),

  markSeen: memberProcedure("achievement", "update", BADGES)
    .input(badgeRef.extend({ kind: z.enum(["BADGE", "LEVEL", "LOOK"]) }))
    .output(okSchema)
    .mutation(notBuilt),

  /** By the student's mentor or course staff. Earns no points. */
  giveBadge: courseProcedure("achievement", "give", BADGES)
    .input(
      z.object({
        username: usernameSchema,
        badge: z.enum(["MENTORS_PICK", "THANK_YOU"]),
        submissionId: submissionIdSchema.optional(),
        sentence: z.string().trim().min(20).max(300),
      }),
    )
    .output(z.object({ evidenceId: z.string() }))
    .mutation(notBuilt),

  /** The student sees the reason. The record stays. */
  takeBack: courseProcedure("achievement", "give", BADGES)
    .input(
      z.object({
        evidenceId: idSchema,
        reason: z.string().trim().min(5).max(300),
      }),
    )
    .output(okSchema)
    .mutation(notBuilt),

  given: courseProcedure("achievement", "audit", BADGES, "manage")
    .input(cursorInput)
    .output(
      z.object({
        items: z.array(
          evidenceSchema.extend({ student: personSchema, badge: z.string() }),
        ),
        nextCursor: nextCursorSchema,
      }),
    )
    .query(notBuilt),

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
