import { z } from "zod";

import { isDayKey } from "@tutly/utils/engagement";

import { personSchema } from "./home";

export const PLAN_LIMITS = {
  title: 500,
  note: 10_000,
  /** Of one request; a device sends the rest in the next one. */
  changes: 200,
  /** Of one student. */
  openTodos: 3000,
  trackers: 200,
  entries: 40_000,
  sessions: 40_000,
  /** Of one list. */
  items: 1000,
  doneDays: 60,
  sessionDays: 60,
  focusSec: 4 * 60 * 60,
  restSec: 60 * 60,
  deletedDays: 60,
} as const;

const daySchema = z.string().refine(isDayKey, "Not a day");
const TIME = "([01]\\d|2[0-3]):[0-5]\\d";
const timeSchema = z.string().regex(new RegExp(`^${TIME}$`), "Not a time");
/** The last moment, "2026-12-31T17:00", or a whole day. India time. */
const dueSchema = z
  .string()
  .regex(new RegExp(`^.{10}(T${TIME})?$`), "Not a deadline")
  .refine((due) => isDayKey(due.slice(0, 10)), "Not a day");
const instant = z.number().int().nonnegative();

export const repeatSchema = z.object({
  every: z.enum(["day", "week", "month"]),
  step: z.number().int().min(1).max(99),
  weekdays: z.array(z.number().int().min(1).max(7)).max(7).optional(),
  monthDay: z.number().int().min(1).max(31).optional(),
  until: daySchema.optional(),
});

const planId = z.string().regex(/^[\w:.~-]{1,100}$/, "Not an id");

/** What a device changed: fields, and when, by the clock of the device. */
const changeOf = <T extends z.ZodRawShape>(fields: z.ZodObject<T>) =>
  z.object({
    id: z.string().regex(/^[\w:.~-]{1,200}$/, "Not an id"),
    set: fields.partial(),
    at: z.record(z.string().max(40), instant),
  });

/** What a device may change. Each field is merged on its own. */
export const todoFieldsSchema = z.object({
  parentId: planId.nullable(),
  title: z.string().max(PLAN_LIMITS.title),
  note: z.string().max(PLAN_LIMITS.note),
  day: daySchema.nullable(),
  time: timeSchema.nullable(),
  due: dueSchema.nullable(),
  minutes: z
    .number()
    .int()
    .min(1)
    .max(24 * 60)
    .nullable(),
  repeat: repeatSchema.nullable(),
  order: z.number(),
  trackerId: planId.nullable(),
  doneAt: z.date().nullable(),
  deletedAt: z.date().nullable(),
});

export type TodoFields = z.infer<typeof todoFieldsSchema>;

export const todoSchema = todoFieldsSchema.extend({
  id: z.string(),
  createdAt: z.date(),
});
export type Todo = z.infer<typeof todoSchema>;

export const trackerItemSchema = z.object({
  id: planId,
  title: z.string().min(1).max(PLAN_LIMITS.title),
  group: z.string().max(200).nullable(),
  link: z
    .url({ protocol: /^https?$/ })
    .max(2048)
    .nullable(),
});
export type TrackerItem = z.infer<typeof trackerItemSchema>;

export const trackerFieldsSchema = z.object({
  title: z.string().max(PLAN_LIMITS.title),
  icon: z.string().regex(/^[a-z0-9-]{1,40}$/, "Not an icon"),
  kind: z.enum(["LIST", "AMOUNT", "DAILY"]),
  unit: z.string().max(30),
  perDay: z.number().int().min(1).max(10_000).nullable(),
  until: daySchema.nullable(),
  untilName: z.string().max(100),
  items: z.array(trackerItemSchema).max(PLAN_LIMITS.items),
  order: z.number(),
  finishedAt: z.date().nullable(),
  deletedAt: z.date().nullable(),
});
export type TrackerFields = z.infer<typeof trackerFieldsSchema>;

export const trackerSchema = trackerFieldsSchema.extend({
  id: z.string(),
  createdAt: z.date(),
});

export const trackerEntryFieldsSchema = z.object({
  trackerId: planId,
  itemId: planId.nullable(),
  day: daySchema,
  amount: z.number().int().min(0).max(100_000),
  note: z.string().max(PLAN_LIMITS.note),
  deletedAt: z.date().nullable(),
});
export type TrackerEntryFields = z.infer<typeof trackerEntryFieldsSchema>;

export const trackerEntrySchema = trackerEntryFieldsSchema.extend({
  id: z.string(),
  createdAt: z.date(),
});

export const focusFieldsSchema = z.object({
  forId: z.string().regex(/^[\w:.~-]{0,110}$/, "Not an id"),
  title: z.string().max(PLAN_LIMITS.title),
  trackerId: planId.nullable(),
  /** The room it was started in, whose people then see the title. */
  roomId: z
    .string()
    .regex(/^\w{1,40}$/, "Not an id")
    .nullable(),
  startedAt: z.date().nullable(),
  endsAt: z.date().nullable(),
  lengthSec: z.number().int().min(0).max(PLAN_LIMITS.focusSec),
  restSec: z.number().int().min(0).max(PLAN_LIMITS.restSec),
  pausedAt: z.date().nullable(),
  answeredAt: z.date().nullable(),
  closedAt: z.date().nullable(),
  countedAt: z.date().nullable(),
  deletedAt: z.date().nullable(),
});
export type FocusFields = z.infer<typeof focusFieldsSchema>;

export const focusSchema = focusFieldsSchema.extend({
  id: z.string(),
  createdAt: z.date(),
});

const changesOf = <T extends z.ZodRawShape>(fields: z.ZodObject<T>) =>
  z.array(changeOf(fields)).max(PLAN_LIMITS.changes).default([]);

export const syncInputSchema = z.object({
  /** From the last answer. Without it, everything is sent. */
  cursor: z.string().max(40).nullable(),
  /** The clock of the device now, to correct the times of the changes. */
  sentAt: instant,
  todos: changesOf(todoFieldsSchema),
  trackers: changesOf(trackerFieldsSchema),
  entries: changesOf(trackerEntryFieldsSchema),
  sessions: changesOf(focusFieldsSchema),
});
export type SyncInput = z.infer<typeof syncInputSchema>;

export const syncOutputSchema = z.object({
  cursor: z.string(),
  /** The clock of the server, for a device whose clock is wrong. */
  now: z.date(),
  /** This is all there is: forget the others. */
  isAll: z.boolean(),
  todos: z.array(todoSchema),
  trackers: z.array(trackerSchema),
  entries: z.array(trackerEntrySchema),
  sessions: z.array(focusSchema),
});

/** A list behind a link: what is to be done, and nothing about who did what. */
export const sharedTrackerSchema = trackerFieldsSchema
  .pick({ title: true, icon: true, kind: true, unit: true, perDay: true })
  .extend({
    items: z.array(trackerItemSchema),
    sharedBy: z.string(),
  });
export type SharedTracker = z.infer<typeof sharedTrackerSchema>;

/** What may stand on the picture of a week. */
export const weekCardSchema = z.object({
  /** `null` below 18, and while the age is not known. */
  person: z
    .object({
      name: z.string(),
      /** The file itself, "data:image/png;base64,…". */
      photo: z.string().nullable(),
    })
    .nullable(),
  isYoung: z.boolean(),
  /** The student's page, when everybody can open it. */
  page: z.string().nullable(),
});
export type WeekCard = z.infer<typeof weekCardSchema>;

export const courseWorkSchema = z.object({
  /** What matters now, what is planned, and what was done lately. */
  items: z.array(
    z.object({
      /** The id of its `Todo` when the student plans it. */
      key: z.string(),
      kind: z.enum(["LIVE", "WATCH", "ASSIGNMENT"]),
      id: z.string(),
      title: z.string(),
      /** Its own number, or that of the class of an assignment. */
      classNumber: z.number().int().nullable(),
      course: z.object({ id: z.string(), title: z.string() }),
      /** A course the student has made. */
      isOwn: z.boolean(),
      /** Of the class. A live one starts then. */
      heldAt: z.date().nullable(),
      endsAt: z.date().nullable(),
      due: dueSchema.nullable(),
      isNew: z.boolean(),
      hasStarted: z.boolean(),
      tests: z
        .object({ passed: z.number().int(), total: z.number().int() })
        .nullable(),
      /** Watched, attended or handed in. */
      doneAt: z.date().nullable(),
    }),
  ),
  holidays: z.array(
    z.object({ name: z.string(), from: daySchema, to: daySchema }),
  ),
  mentor: personSchema.nullable(),
  /** Nothing opened, attended or handed in yet. */
  isNew: z.boolean(),
  /** Active before, but not for a while: go on where they stopped. */
  isBack: z.boolean(),
});

export type CourseWork = z.infer<typeof courseWorkSchema>;
export type CourseWorkItem = CourseWork["items"][number];
