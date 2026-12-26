import { z } from "zod";

import type { Paper, QuestionContent } from "@tutly/utils/papers";
import {
  EMPTY_PAPER,
  PAPER_LIMITS,
  QUESTION_LIMITS,
  REPORTED,
} from "@tutly/utils/papers";

import { courseIdSchema, idSchema, usernameSchema } from "./common";

const isoTime = z.iso.datetime();
const marks = z.number().int().min(0).max(PAPER_LIMITS.points);

const partSchema = z.object({
  id: idSchema.max(40),
  title: z.string().trim().max(120).optional(),
  items: z
    .array(
      z
        .object({
          id: idSchema.max(40),
          question: idSchema.max(60).optional(),
          exercise: idSchema.max(60).optional(),
          points: marks,
        })
        .refine((item) => Boolean(item.question) !== Boolean(item.exercise), {
          message: "Name a question or an exercise",
        }),
    )
    .max(PAPER_LIMITS.items),
  pick: z.number().int().min(1).max(PAPER_LIMITS.items).optional(),
  wrong: marks.optional(),
});

const ADDRESS_RANGE = /^[0-9a-f.:]+(?:\/\d{1,3})?$/i;

export const watchSchema = z.object({
  leaving: z.boolean(),
  fullScreen: z.boolean(),
  noPaste: z.boolean(),
  oneDevice: z.boolean(),
  networks: z
    .array(z.string().trim().max(60).regex(ADDRESS_RANGE, "Unknown address"))
    .max(20),
});

const needsSchema = z.record(
  usernameSchema,
  z.object({
    extraMinutes: z.number().int().min(0).max(PAPER_LIMITS.minutes).optional(),
    ignoreLeaving: z.boolean().optional(),
  }),
);

/** What a teacher sets. What happens later has endpoints of its own. */
export const paperInputSchema = z.object({
  parts: z.array(partSchema).max(PAPER_LIMITS.parts),
  shuffleQuestions: z.boolean(),
  shuffleOptions: z.boolean(),
  severalRight: z.enum(["all", "share"]),
  exerciseResults: z.enum(["all", "visible", "none"]).default("visible"),
  watch: watchSchema,
  needs: needsSchema,
  only: z.array(usernameSchema).max(2_000).optional(),
  /** When a draft is meant to open. Students hear of it once it is planned. */
  wantedAt: isoTime.optional(),
});

const storedPaperSchema = paperInputSchema.extend({
  messages: z.array(z.object({ at: isoTime, text: z.string() })).default([]),
  corrections: z.record(z.string(), z.array(z.string())).default({}),
  checked: z.array(z.string()).default([]),
  marksShownAt: isoTime.optional(),
  answersShownAt: isoTime.optional(),
});

export type StoredPaper = z.infer<typeof storedPaperSchema>;

/** Older rows may lack a rule that was added since. */
export function readPaper(stored: unknown): StoredPaper {
  const given = (stored ?? {}) as Partial<Paper>;
  return storedPaperSchema.parse({
    ...EMPTY_PAPER,
    ...given,
    watch: { ...EMPTY_PAPER.watch, ...given.watch },
  });
}

export const testInputSchema = z.object({
  /** Without it a new test is made. */
  testId: idSchema.optional(),
  courseId: courseIdSchema,
  title: z.string().trim().min(1, "Give the test a name").max(200),
  details: z.string().max(20_000).optional(),
  opensAt: z.date().nullable(),
  closesAt: z.date().nullable(),
  minutes: z.number().int().min(1).max(PAPER_LIMITS.minutes).nullable(),
  paper: paperInputSchema,
});

/* -------------------------------------------------------------------------- */
/* Questions                                                                  */
/* -------------------------------------------------------------------------- */

const optionSchema = z.object({
  id: z.string().min(1).max(40),
  text: z.string(),
});
const explained = { explanation: z.string().optional() };
const nothing = z.record(z.string(), z.never()).default({});

const bodyAndAnswer = {
  SINGLE_CHOICE: {
    body: z.object({ options: z.array(optionSchema) }),
    answer: z.object({ ...explained, right: z.array(z.string()) }),
  },
  BLANKS: {
    body: nothing,
    answer: z.object({
      ...explained,
      blanks: z.array(
        z.object({
          accepted: z.array(z.string()).max(QUESTION_LIMITS.accepted),
          tolerance: z.number().min(0).optional(),
          matchCase: z.boolean().optional(),
        }),
      ),
    }),
  },
  MATCH: {
    body: z.object({
      left: z.array(optionSchema),
      right: z.array(optionSchema),
    }),
    answer: z.object({
      ...explained,
      pairs: z.record(z.string(), z.string()),
    }),
  },
  OUTPUT: {
    body: nothing,
    answer: z.object({
      ...explained,
      accepted: z.array(z.string()).max(QUESTION_LIMITS.accepted),
    }),
  },
  TEXT: {
    body: z.object({
      maxWords: z.number().int().min(1).max(5_000).optional(),
    }),
    answer: z.object({ ...explained, sample: z.string().optional() }),
  },
} as const;

const text = z.string();

/** Only the form. `questionProblems` says what else is wrong, in words. */
export const questionContentSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("SINGLE_CHOICE"),
    text,
    ...bodyAndAnswer.SINGLE_CHOICE,
  }),
  z.object({
    kind: z.literal("MULTIPLE_CHOICE"),
    text,
    ...bodyAndAnswer.SINGLE_CHOICE,
  }),
  z.object({ kind: z.literal("BLANKS"), text, ...bodyAndAnswer.BLANKS }),
  z.object({ kind: z.literal("MATCH"), text, ...bodyAndAnswer.MATCH }),
  z.object({ kind: z.literal("OUTPUT"), text, ...bodyAndAnswer.OUTPUT }),
  z.object({ kind: z.literal("TEXT"), text, ...bodyAndAnswer.TEXT }),
]);

/** A stored row as the content the rules work with. */
export const readQuestion = (row: {
  kind: string;
  text: string;
  body: unknown;
  answer: unknown;
}): QuestionContent =>
  questionContentSchema.parse({
    kind: row.kind,
    text: row.text,
    body: row.body,
    answer: row.answer,
  }) as QuestionContent;

/* -------------------------------------------------------------------------- */
/* Writing                                                                    */
/* -------------------------------------------------------------------------- */

const word = z.string().max(1_000);
const place = z.number().int().min(0).max(QUESTION_LIMITS.pairs);

export const givenSchema = z.union([
  z.string().max(20_000),
  z.array(place.nullable()).max(QUESTION_LIMITS.pairs),
  z.array(word).max(QUESTION_LIMITS.blanks),
]);

const questionNumber = z.string().regex(/^[1-9]\d{0,2}$/);

/** Chosen by the browser: one for the device, one for the open page. */
export const seatSchema = z.object({
  device: z.string().min(16).max(64),
  tab: z.string().min(16).max(64),
});
export type Seat = z.infer<typeof seatSchema>;

/** Written before the end and sent after it. */
export const lateSchema = z.object({
  answers: z
    .record(
      questionNumber,
      z.object({
        given: givenSchema.nullable(),
        /** By the clock of the page, which nobody can check. */
        writtenAt: z.date(),
      }),
    )
    .refine((answers) => Object.keys(answers).length <= PAPER_LIMITS.items),
  offlineSince: z.date().nullable(),
});

export const changesSchema = z.object({
  /** By the number of the question, `null` clears an answer. */
  answers: z
    .record(questionNumber, givenSchema.nullable())
    .refine((answers) => Object.keys(answers).length <= PAPER_LIMITS.items)
    .optional(),
  /** Every question marked for later. */
  later: z
    .array(z.number().int().min(1).max(PAPER_LIMITS.items))
    .max(PAPER_LIMITS.items)
    .optional(),
  events: z
    .array(
      z.object({
        kind: z.enum(REPORTED),
        seconds: z.number().int().min(0).max(86_400).optional(),
        length: z.number().int().min(0).max(1_000_000).optional(),
        isBlocked: z.boolean().optional(),
        question: z.number().int().min(1).max(PAPER_LIMITS.items).optional(),
      }),
    )
    .max(50)
    .optional(),
});
export type Changes = z.infer<typeof changesSchema>;
