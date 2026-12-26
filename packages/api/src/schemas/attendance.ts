import { z } from "zod";

import { withoutEmail } from "@tutly/utils/attendance";

import {
  classIdSchema,
  courseIdSchema,
  paginationSchema,
  usernameSchema,
} from "./common";

const momentSchema = z.iso.datetime({ offset: true }).nullable();

/** The browser has removed email addresses already; this is the second lock. */
const typedNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .transform((name) => withoutEmail(name) || "No name");

const joinSchema = z.object({
  name: typedNameSchema,
  minutes: z.number().min(0).max(1440),
  from: momentSchema,
  to: momentSchema,
});
const joinsSchema = z.array(joinSchema).min(1).max(200);

const openNameSchema = z.object({ name: typedNameSchema, joins: joinsSchema });
const settledNameSchema = z.object({
  name: typedNameSchema,
  username: usernameSchema,
});

export const uploadContextSchema = z.object({ courseId: courseIdSchema });

export const saveReportSchema = z
  .object({
    classId: classIdSchema,
    /** People who stayed this many minutes count as present. */
    presentFrom: z.number().int().min(1).max(600),
    /** For a class that has attendance. Ask staff before sending the others. */
    ifUploaded: z.enum(["REFUSE", "REPLACE", "ADD"]).default("REFUSE"),
    people: z
      .array(z.object({ username: usernameSchema, joins: joinsSchema }))
      .max(3000),
    /** Names nobody has placed yet. They are kept, so that this can wait. */
    open: z.array(openNameSchema).max(1000).default([]),
    /** Names that staff placed by hand, to be remembered for the next upload. */
    settled: z.array(settledNameSchema).max(1000).default([]),
  })
  .refine(({ people, open }) => people.length + open.length > 0, {
    message: "The report names nobody",
  });

export const setPresentFromSchema = z.object({
  classId: classIdSchema,
  presentFrom: z.number().int().min(1).max(600),
});

export const setAttendedSchema = z.object({
  classId: classIdSchema,
  username: usernameSchema,
  /** `null` takes an earlier answer back. */
  attended: z.boolean().nullable(),
});

export const placeNameSchema = z.object({
  courseId: courseIdSchema,
  name: typedNameSchema,
  /** `null`: not a student, so take the name off the list. */
  username: usernameSchema.nullable(),
  /** Only these classes. Needed for names such as "iPhone". */
  classIds: z.array(classIdSchema).min(1).max(500).optional(),
});

/** What `Class.attendanceReport` holds. */
export const attendanceReportSchema = z.object({
  by: z.string(),
  at: z.string(),
  presentFrom: z.number(),
  open: z.array(openNameSchema),
  settled: z.array(settledNameSchema),
});

/** `EARLY`: in the report, but for too short. */
export const attendanceMarkSchema = z.enum(["THERE", "EARLY", "AWAY"]);

const overviewClassSchema = z.object({
  id: z.string(),
  courseId: z.string(),
  /** From the title, or else the place. `null` for a class in between. */
  number: z.number().int().nullable(),
  title: z.string(),
  heldAt: z.date(),
  hasTime: z.boolean(),
  /** Without it nobody is missing: the report is. */
  isTaken: z.boolean(),
  /** All counts are about students who are in the course today. */
  recorded: z.number().int(),
  present: z.number().int(),
  early: z.number().int(),
  report: z
    .object({
      by: z.string(),
      at: z.string(),
      presentFrom: z.number().int(),
      openNames: z.number().int(),
    })
    .nullable(),
});

export const attendanceOverviewSchema = z.object({
  courses: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      /** All numbers of a mentor are about their own students. */
      students: z.number().int(),
      classes: z.array(overviewClassSchema),
    }),
  ),
  /** `null` for a mentor, who cannot place names. */
  openNames: z
    .object({
      names: z.number().int(),
      classes: z.number().int(),
      first: z.array(z.string()).max(2),
    })
    .nullable(),
});

export const studentFilterSchema = z.enum(["all", "missedLast3", "atLeast75"]);

export const studentsInputSchema = paginationSchema.extend({
  courseId: courseIdSchema,
  search: z.string().trim().max(100).optional(),
  filter: studentFilterSchema.default("all"),
});

export const attendanceStudentsSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      username: z.string(),
      name: z.string(),
      image: z.string().nullable(),
      attended: z.number().int(),
      /** Classes that count for this student. Without any there is no share. */
      held: z.number().int(),
      /** At most five, the oldest first. */
      last: z.array(attendanceMarkSchema).max(5),
      missedInARow: z.number().int(),
    }),
  ),
  total: z.number().int(),
  page: z.number().int(),
  limit: z.number().int(),
  totalPages: z.number().int(),
  /** With the search, for the tabs. */
  counts: z.record(studentFilterSchema, z.number().int()),
});

export const attendanceClassSchema = overviewClassSchema
  .omit({ courseId: true, recorded: true, report: true })
  .extend({
    course: z.object({ id: z.string(), title: z.string() }),
    students: z.number().int(),
    report: z
      .object({
        by: z.object({
          username: z.string(),
          name: z.string(),
          image: z.string().nullable(),
        }),
        at: z.string(),
        presentFrom: z.number().int(),
        openNames: z.number().int(),
      })
      .nullable(),
    hasRecording: z.boolean(),
    /** Students who were not there and were not told about the recording. */
    canSendTo: z.number().int(),
    recordingSentAt: z.date().nullable(),
  });

export type AttendanceClass = z.infer<typeof attendanceClassSchema>;
export type AttendanceOverview = z.infer<typeof attendanceOverviewSchema>;
export type AttendanceStudents = z.infer<typeof attendanceStudentsSchema>;
export type StudentFilter = z.infer<typeof studentFilterSchema>;
export type PlaceName = z.output<typeof placeNameSchema>;
export type SaveReport = z.output<typeof saveReportSchema>;
export type AttendanceReport = z.infer<typeof attendanceReportSchema>;
