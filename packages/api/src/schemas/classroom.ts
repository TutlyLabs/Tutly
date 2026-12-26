import { z } from "zod";

import {
  ClassType,
  LiveProvider,
  VideoStatus,
  VideoType,
} from "@tutly/db/browser";
import {
  MAX_CHAPTER_TITLE,
  MAX_CHAPTERS,
  MAX_VIDEO_SEC,
  tidyChapters,
} from "@tutly/utils/chapters";
import { isDayKey } from "@tutly/utils/engagement";

export const secondSchema = z.number().int().min(0).max(MAX_VIDEO_SEC);

export const chapterSchema = z.object({
  /** The second it starts at. */
  at: secondSchema,
  title: z.string().trim().min(1).max(MAX_CHAPTER_TITLE),
});
export const chaptersSchema = z
  .array(chapterSchema)
  .max(MAX_CHAPTERS)
  .transform(tidyChapters);

/** An India day. */
export const daySchema = z.string().refine(isDayKey, "Use YYYY-MM-DD");

/** A course or a folder. */
export const refSchema = z.object({ id: z.string(), title: z.string() });

/** A person shown to classmates. */
export const personSchema = z.object({
  username: z.string(),
  name: z.string(),
  image: z.string().nullable(),
});

/** `RECORDING` also covers a live class that has ended and has one. */
export const stageSchema = z.enum([
  "UPCOMING",
  "LIVE",
  "ENDED_WITHOUT_RECORDING",
  "PROCESSING",
  "FAILED",
  "RECORDING",
  "NO_VIDEO",
]);

/**
 * The caller's strongest record of a class. `NONE` is not "missed": nobody took
 * attendance, or nothing is known. `DONE` can be the student's own word.
 */
export const classRecordSchema = z.enum([
  "DONE",
  "ATTENDED",
  "OPENED",
  "MISSED",
  "NONE",
]);

export const classMapSchema = z.object({
  course: refSchema,
  classes: z.array(
    z.object({
      id: z.string(),
      number: z.number().int(),
      title: z.string(),
      folder: refSchema.nullable(),
      day: daySchema,
      type: z.enum(ClassType),
      stage: stageSchema,
      startsAt: z.date().nullable(),
      /** Assumed two hours after the start when staff left it out. */
      endsAt: z.date().nullable(),
      record: classRecordSchema,
    }),
  ),
  /** The next class for the caller; the home page follows the same rule. */
  nextClassId: z.string().nullable(),
});

/** What a screen may offer for a video. */
export const videoAbilitiesSchema = z.object({
  /** The player reports its position. */
  resume: z.boolean(),
  /** Chapters can be buttons; otherwise they are times in text. */
  jumpToChapter: z.boolean(),
  /** The length is known. */
  length: z.boolean(),
});

export const progressSchema = z.object({
  openedAt: z.date().nullable(),
  /** The latest visit or report. */
  lastAt: z.date().nullable(),
  doneAt: z.date().nullable(),
  /** `STUDENT` is their own word: say "marked as done", not "watched". */
  doneBy: z.enum(["PLAYER", "STUDENT"]).nullable(),
  resumeAtSec: z.number().int().nullable(),
  /** How much was seen, each part once; `null` when it cannot be measured. */
  percent: z.number().int().min(0).max(100).nullable(),
});

const neighbourSchema = z
  .object({ id: z.string(), title: z.string(), day: daySchema })
  .nullable();

export const classPageSchema = z.object({
  id: z.string(),
  title: z.string(),
  type: z.enum(ClassType),
  stage: stageSchema,
  day: daySchema,
  startsAt: z.date().nullable(),
  /** Assumed two hours after the start when staff left it out. */
  endsAt: z.date().nullable(),
  course: refSchema,
  instructor: personSchema,
  place: z.object({
    number: z.number().int(),
    total: z.number().int(),
    folder: refSchema.nullable(),
  }),
  previous: neighbourSchema,
  next: neighbourSchema,
  /** Another class of the course that is live right now. */
  liveNow: z
    .object({ id: z.string(), title: z.string(), startsAt: z.date() })
    .nullable(),
  /** Only until the class has ended. */
  meeting: z
    .object({
      provider: z.enum(LiveProvider).nullable(),
      url: z.string().nullable(),
      meetingId: z.string().nullable(),
      passcode: z.string().nullable(),
    })
    .nullable(),
  /** `null` when there is nothing to show. */
  video: z
    .object({
      id: z.string(),
      type: z.enum(VideoType),
      status: z.enum(VideoStatus),
      /** The playlist of an uploaded video, or the page to embed. */
      src: z.string().nullable(),
      /** YouTube's or Drive's own id, for their players. */
      embedId: z.string().nullable(),
      /** Opens the video outside Tutly; `null` for uploads. */
      openUrl: z.string().nullable(),
      thumbnailUrl: z.string().nullable(),
      captionsUrl: z.string().nullable(),
      durationSec: z.number().int().nullable(),
      can: videoAbilitiesSchema,
      /** While it is being prepared. */
      preparingPercent: z.number().int().nullable(),
    })
    .nullable(),
  record: classRecordSchema,
  progress: progressSchema,
  attendance: z.object({
    state: z.enum(["PRESENT", "ABSENT", "NOT_MARKED"]),
    minutes: z.number().int().nullable(),
  }),
  note: z
    .object({
      text: z.string().nullable(),
      json: z.unknown(),
      tags: z.array(z.string()),
      updatedAt: z.date(),
    })
    .nullable(),
  isBookmarked: z.boolean(),
});

export type Stage = z.infer<typeof stageSchema>;
export type ClassRecord = z.infer<typeof classRecordSchema>;
export type ClassMap = z.infer<typeof classMapSchema>;
export type VideoAbilities = z.infer<typeof videoAbilitiesSchema>;
export type Progress = z.infer<typeof progressSchema>;
export type ClassPage = z.infer<typeof classPageSchema>;
