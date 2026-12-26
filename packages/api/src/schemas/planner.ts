import { z } from "zod";

import { isDayKey } from "@tutly/utils/engagement";

import { personSchema } from "./home";

export const TODO_LIMITS = {
  title: 500,
  note: 10_000,
  /** Of one request; a device sends the rest in the next one. */
  changes: 200,
  /** Open ones of one student. */
  open: 3000,
  doneDays: 60,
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

const todoId = z.string().regex(/^[\w:.~-]{1,100}$/, "Not an id");

/** What a device may change. Each field is merged on its own. */
export const todoFieldsSchema = z.object({
  parentId: todoId.nullable(),
  title: z.string().max(TODO_LIMITS.title),
  note: z.string().max(TODO_LIMITS.note),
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
  doneAt: z.date().nullable(),
  deletedAt: z.date().nullable(),
});

export type TodoFields = z.infer<typeof todoFieldsSchema>;
export const todoFieldNames = todoFieldsSchema.keyof().options;

export const todoChangeSchema = z.object({
  id: todoId,
  set: todoFieldsSchema.partial(),
  /** When each field was changed, by the clock of the device. */
  at: z.partialRecord(todoFieldsSchema.keyof(), instant),
});

export type TodoChange = z.infer<typeof todoChangeSchema>;

export const todoSchema = todoFieldsSchema.extend({
  id: z.string(),
  createdAt: z.date(),
});

export type Todo = z.infer<typeof todoSchema>;

export const syncInputSchema = z.object({
  /** From the last answer. Without it, everything is sent. */
  cursor: z.string().max(40).nullable(),
  /** The clock of the device now, to correct the times of the changes. */
  sentAt: instant,
  changes: z.array(todoChangeSchema).max(TODO_LIMITS.changes),
});

export const syncOutputSchema = z.object({
  cursor: z.string(),
  /** `todos` is all there is: forget the others. */
  isAll: z.boolean(),
  todos: z.array(todoSchema),
});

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
