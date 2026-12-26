import { z } from "zod";

import { attendanceClassSchema, attendanceMarkSchema } from "./attendance";
import { daySchema, refSchema } from "./classroom";

/** Some of the viewer's courses. Without it, all of them. */
export const chosenCoursesSchema = z
  .object({ courseIds: z.array(z.string()).max(500).optional() })
  .optional();

export const personSchema = z.object({
  /** Decides the colour of the picture. */
  id: z.string(),
  username: z.string(),
  name: z.string(),
  image: z.string().nullable(),
});

export const teachingSchema = z.object({
  /** Courses that have not ended. */
  courses: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      students: z.number().int(),
    }),
  ),
  /** Held until now, the latest first. */
  classes: z.array(
    z.object({
      id: z.string(),
      courseId: z.string(),
      /**
       * From the title, or the place in a course where no title has a number.
       * `null` for one in between, such as a class for questions.
       */
      number: z.number().int().nullable(),
      title: z.string(),
      heldAt: z.date(),
      hasRecording: z.boolean(),
      hasAttendance: z.boolean(),
      hasAssignment: z.boolean(),
    }),
  ),
});

export const needSchema = z.object({
  person: personSchema,
  courseId: z.string(),
  reason: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("MISSED"), inARow: z.number().int() }),
    /** `lastWork`: the title of the last assignment handed in. */
    z.object({ kind: z.literal("STOPPED"), lastWork: z.string() }),
  ]),
  /** At most five classes, the oldest first. */
  last: z.array(attendanceMarkSchema).max(5),
});

export const peopleSchema = z.object({
  /** Only mentors where something is open. */
  mentors: z.array(
    z.object({
      person: personSchema,
      /** Handed in lately and without a mark. */
      toMark: z.number().int(),
      since: z.date().nullable(),
      /** The old pile. */
      older: z.number().int(),
      /** Own students who missed the last three classes or more. */
      missing: z.number().int(),
    }),
  ),
  lookAt: z.array(needSchema).max(3),
});

export const questionsSchema = z
  .array(
    z.object({
      id: z.string(),
      text: z.string(),
      person: personSchema,
      courseId: z.string(),
      askedAt: z.date(),
    }),
  )
  .max(3);

export const allQuestionsSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      text: z.string(),
      person: personSchema,
      course: z.object({ id: z.string(), title: z.string() }),
      class: z
        .object({
          id: z.string(),
          title: z.string(),
          number: z.number().int().nullable(),
        })
        .nullable(),
      atSec: z.number().int().nullable(),
      askedAt: z.date(),
      /** The latest one by a classmate. */
      answer: z.object({ by: z.string(), text: z.string() }).nullable(),
    }),
  ),
  nextCursor: z.string().nullable(),
});

const testsSchema = z.object({
  /** Visible tests of the latest run. */
  passed: z.number().int(),
  total: z.number().int(),
});

const numberedClassSchema = z.object({
  id: z.string(),
  number: z.number().int().nullable(),
  title: z.string(),
});

export const studentHomeSchema = z.object({
  /** Running courses, or all when none is left, newest first. */
  courses: z.array(refSchema),
  /** `null` for somebody without a course. */
  course: refSchema.nullable(),
  teacher: personSchema.nullable(),
  mentor: personSchema.nullable(),
  /** Has not opened, attended or handed in anything in this course. */
  isNew: z.boolean(),
  /** Playgrounds and coding platforms are of use here. */
  usesCode: z.boolean(),
  classCount: z.number().int(),
  watch: z
    .array(
      numberedClassSchema.extend({
        heldAt: z.date(),
        tag: z.enum(["NEW", "MISSED"]).nullable(),
        isLive: z.boolean(),
        hasRecording: z.boolean(),
        /** Watching it makes the day count, see `COUNTED_VIDEOS`. */
        countsForDay: z.boolean(),
      }),
    )
    .max(3),
  /** A due date ahead first, then the newest class. */
  todo: z
    .array(
      refSchema.extend({
        classNumber: z.number().int().nullable(),
        addedAt: z.date(),
        dueDate: z.date().nullable(),
        hasStarted: z.boolean(),
        tests: testsSchema.nullable(),
      }),
    )
    .max(3),
  openWork: z.number().int(),
  totals: z.object({
    handedIn: z.number().int(),
    work: z.number().int(),
    attended: z.number().int(),
    /** Classes with attendance since the student joined. */
    held: z.number().int(),
    /** Out of 10. */
    average: z.number().nullable(),
  }),
});

/** How much of what happened lately a page gets. */
export const LATELY_SHOWN = { home: 5, all: 12 };

const at = z.date();
export const latelySchema = z
  .array(
    z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("MARKED"),
        at,
        work: refSchema,
        score: z.number(),
        maxScore: z.number().nullable(),
        by: z.string().nullable(),
      }),
      z.object({
        kind: z.literal("HANDED_IN"),
        at,
        work: refSchema,
        tests: testsSchema.nullable(),
        /** `null` while it is with the mentor. */
        mark: z
          .object({ score: z.number(), maxScore: z.number().nullable() })
          .nullable(),
      }),
      z.object({
        kind: z.literal("CLASS"),
        at,
        class: numberedClassSchema.extend({ hasRecording: z.boolean() }),
      }),
      /** To me alone, or by my mentor in a group of the course. */
      z.object({
        kind: z.literal("WROTE"),
        at,
        person: personSchema,
        text: z.string(),
        groupId: z.string(),
      }),
      z.object({
        kind: z.literal("ANSWERED"),
        at,
        person: personSchema,
        text: z.string(),
        questionId: z.string(),
      }),
    ]),
  )
  .max(LATELY_SHOWN.all);

/** Monday to Sunday. */
export const weekSchema = z
  .array(z.object({ day: daySchema, isActive: z.boolean() }))
  .length(7);

export const groupsSchema = z.array(
  refSchema.extend({
    /** The mentor's own. */
    students: z.number().int(),
    inCourse: z.number().int(),
    /** The chat of the mentor with this group. */
    chatId: z.string().nullable(),
  }),
);

/** An assignment, and what its tests say it is about. */
const topicWorkSchema = refSchema.extend({ topic: z.string().nullable() });

export const needReasonSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("MISSED"),
    inARow: z.number().int(),
    attended: z.number().int(),
    held: z.number().int(),
    lastThere: z.date().nullable(),
  }),
  /** Only next to `MISSED`. */
  z.object({ kind: z.literal("NOTHING_HANDED_IN") }),
  /** `lastWork`: the title of the last assignment handed in. */
  z.object({ kind: z.literal("STOPPED"), lastWork: z.string() }),
  /** The same visible test failed this many times in a row. */
  z.object({
    kind: z.literal("STUCK"),
    work: topicWorkSchema,
    test: z.string(),
    times: z.number().int(),
  }),
  /** Twice or more in the last five classes, the oldest first. */
  z.object({
    kind: z.literal("LEFT_EARLY"),
    minutes: z.array(z.number().int()),
  }),
]);

export const mentorNeedsSchema = z.object({
  counts: z.object({
    all: z.number().int(),
    missed: z.number().int(),
    stopped: z.number().int(),
    stuck: z.number().int(),
  }),
  /** The most useful first, each with the main reason first. */
  items: z.array(
    z.object({
      person: personSchema,
      reasons: z.array(needReasonSchema).min(1),
      last: z.array(attendanceMarkSchema).max(5),
    }),
  ),
});

export const toMarkSchema = z.object({
  /** Handed in during the last 30 days and without a mark. */
  total: z.number().int(),
  /** The old pile. */
  older: z.number().int(),
  items: z
    .array(
      z.object({
        submissionId: z.string(),
        person: personSchema,
        work: topicWorkSchema,
        submittedAt: z.date(),
        tests: testsSchema.nullable(),
      }),
    )
    .max(5),
});

const shareSchema = z.object({
  present: z.number().int(),
  students: z.number().int(),
});

export const presentSchema = z.object({
  /** The last class with attendance, as on its own page. */
  last: attendanceClassSchema.nullable(),
  /** The last ten with attendance, the oldest first. */
  classes: z
    .array(
      numberedClassSchema.extend({
        heldAt: z.date(),
        group: shareSchema,
        course: shareSchema,
      }),
    )
    .max(10),
});

export type Teaching = z.infer<typeof teachingSchema>;
export type Need = z.infer<typeof needSchema>;
export type People = z.infer<typeof peopleSchema>;
export type Questions = z.infer<typeof questionsSchema>;
export type AllQuestions = z.infer<typeof allQuestionsSchema>;
export type StudentHome = z.infer<typeof studentHomeSchema>;
export type Lately = z.infer<typeof latelySchema>;
export type Week = z.infer<typeof weekSchema>;
export type Groups = z.infer<typeof groupsSchema>;
export type NeedReason = z.infer<typeof needReasonSchema>;
export type MentorNeeds = z.infer<typeof mentorNeedsSchema>;
export type ToMark = z.infer<typeof toMarkSchema>;
export type Present = z.infer<typeof presentSchema>;
