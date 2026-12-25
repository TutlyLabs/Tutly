import { z } from "zod";

import { LivePollStatus, LiveProvider, RequestStatus } from "@tutly/db/browser";

import { classProcedure, notBuilt } from "../lib/engagement/procedures";
import { idSchema } from "../schemas/common";
import {
  cursorInput,
  nextCursorSchema,
  okSchema,
  personSchema,
} from "../schemas/engagement";
import { optionSchema } from "../schemas/questions";
import { createTRPCRouter } from "../trpc";

const LIVE = "engagement.liveClass";
const POLLS = "engagement.livePolls";
const PRESENCE = "engagement.livePresence";

const sessionSchema = z.object({
  streamProvider: z.enum(LiveProvider).nullable(),
  streamUrl: z.string().nullable(),
  startedAt: z.date().nullable(),
  endedAt: z.date().nullable(),
  isChatOpen: z.boolean(),
  slowModeSec: z.number().int(),
  here: z.number().int(),
});

const messageSchema = z.object({
  id: z.string(),
  sender: personSchema,
  isStaff: z.boolean(),
  content: z.string(),
  createdAt: z.date(),
});

const pollSchema = z.object({
  id: z.string(),
  prompt: z.string(),
  options: z.array(optionSchema),
  status: z.enum(LivePollStatus),
  closesAt: z.date().nullable(),
  myChoice: z.string().nullable(),
  /** `null` while the poll is open. */
  result: z
    .object({
      votes: z.number().int(),
      byOption: z.array(
        z.object({ optionId: z.string(), votes: z.number().int() }),
      ),
      correctChoice: z.string().nullable(),
      myPlace: z.number().int().nullable(),
    })
    .nullable(),
});

export const liveRouter = createTRPCRouter({
  session: classProcedure("liveClass", "join", LIVE)
    .output(sessionSchema)
    .query(notBuilt),

  configure: classProcedure("liveClass", "host", LIVE, "manage")
    .input(
      z.object({
        streamProvider: z.enum(LiveProvider).nullable().optional(),
        streamUrl: z
          .url({ protocol: /^https$/ })
          .nullable()
          .optional(),
        isChatOpen: z.boolean().optional(),
        slowModeSec: z.number().int().min(0).max(60).optional(),
      }),
    )
    .output(sessionSchema)
    .mutation(notBuilt),

  setState: classProcedure("liveClass", "host", LIVE, "manage")
    .input(z.object({ state: z.enum(["STARTED", "ENDED"]) }))
    .output(sessionSchema)
    .mutation(notBuilt),

  messages: classProcedure("liveClass", "join", LIVE)
    .input(cursorInput)
    .output(
      z.object({ items: z.array(messageSchema), nextCursor: nextCursorSchema }),
    )
    .query(notBuilt),

  sendMessage: classProcedure("liveClass", "join", LIVE)
    .input(z.object({ content: z.string().trim().min(1).max(500) }))
    .output(messageSchema)
    .mutation(notBuilt),

  removeMessage: classProcedure("liveClass", "host", LIVE, "manage")
    .input(z.object({ messageId: idSchema }))
    .output(okSchema)
    .mutation(notBuilt),

  polls: classProcedure("liveClass", "join", POLLS)
    .output(z.array(pollSchema))
    .query(notBuilt),

  startPoll: classProcedure("liveClass", "host", POLLS, "manage")
    .input(
      z.object({
        questionId: idSchema.optional(),
        prompt: z.string().trim().min(1).max(500),
        options: z.array(optionSchema).min(2).max(6),
        seconds: z.number().int().min(15).max(120).default(45),
        showRanking: z.boolean().default(false),
      }),
    )
    .output(pollSchema)
    .mutation(notBuilt),

  /** Also marks the right option, which may follow after closing. */
  closePoll: classProcedure("liveClass", "host", POLLS, "manage")
    .input(z.object({ pollId: idSchema, correctChoice: idSchema.optional() }))
    .output(pollSchema)
    .mutation(notBuilt),

  vote: classProcedure("liveClass", "join", POLLS)
    .input(z.object({ pollId: idSchema, choice: idSchema }))
    .output(okSchema)
    .mutation(notBuilt),

  /** Sent while the class is open and playing; the server measures the time. */
  beat: classProcedure("liveClass", "join", PRESENCE)
    .output(okSchema)
    .mutation(notBuilt),

  confirmCode: classProcedure("liveClass", "join", PRESENCE)
    .input(z.object({ code: z.string().trim().min(4).max(8) }))
    .output(okSchema)
    .mutation(notBuilt),

  showCode: classProcedure("liveClass", "host", PRESENCE, "manage")
    .output(z.object({ code: z.string(), expiresAt: z.date() }))
    .mutation(notBuilt),

  presence: classProcedure("attendance", "create", PRESENCE, "manage")
    .output(
      z.object({
        confirmedAt: z.date().nullable(),
        rows: z.array(
          z.object({
            student: personSchema,
            minutes: z.number().int(),
            codeConfirmed: z.boolean(),
            suggested: z.boolean(),
          }),
        ),
      }),
    )
    .query(notBuilt),

  /** Writes the attendance the instructor has checked. */
  confirmAttendance: classProcedure("attendance", "create", PRESENCE, "manage")
    .input(
      z.object({
        rows: z
          .array(z.object({ username: idSchema, attended: z.boolean() }))
          .min(1),
      }),
    )
    .output(okSchema)
    .mutation(notBuilt),

  askToCorrect: classProcedure("attendance", "read", PRESENCE)
    .input(z.object({ note: z.string().trim().min(1).max(300) }))
    .output(z.object({ status: z.enum(RequestStatus) }))
    .mutation(notBuilt),

  /** The student's mentor or course staff. */
  answerCorrection: classProcedure("attendance", "list", PRESENCE)
    .input(
      z.object({
        username: idSchema,
        decision: z.enum(["ACCEPTED", "DECLINED"]),
        note: z.string().max(300).optional(),
      }),
    )
    .output(okSchema)
    .mutation(notBuilt),
});
