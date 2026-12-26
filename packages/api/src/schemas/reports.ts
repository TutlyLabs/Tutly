import { z } from "zod";

import { refSchema } from "./classroom";
import { courseIdSchema, paginationSchema, usernameSchema } from "./common";
import { mentorNeedsSchema, personSchema } from "./home";

const count = z.number().int();
/** 0 to 100, `null` when there is nothing to divide by. */
const percent = count.nullable();
/** Out of 10. */
const mark = z.number().nullable();

export const REPORT_GROUPS = [
  "ALL",
  "NO_MENTOR",
  "NOT_HERE",
  "NEVER_HERE",
  "NOTHING_HANDED_IN",
] as const;

export const STUDENT_SORTS = [
  "ATTENDANCE",
  "HANDED_IN",
  "MARKS",
  "LAST_HERE",
] as const;

/** Without it the names decide. */
export const studentSortSchema = z.object({
  by: z.enum(STUDENT_SORTS),
  /** The other way round, the lowest is first. */
  highestFirst: z.boolean(),
});

export const reportStudentsInput = paginationSchema.extend({
  courseId: courseIdSchema,
  group: z.enum(REPORT_GROUPS).default("ALL"),
  mentorUsername: usernameSchema.optional(),
  sort: studentSortSchema.optional(),
  search: z.string().trim().max(100).default(""),
});

export const courseReportSchema = z.object({
  students: count,
  attendance: percent,
  handedIn: percent,
  /** New work without a mark. */
  toMark: count,
  /** Held until now, the oldest first. `present` is a percentage. */
  classes: z.array(
    z.object({
      id: z.string(),
      number: count.nullable(),
      title: z.string(),
      heldAt: z.date(),
      /** `null` without a report: nobody is missing, the report is. */
      present: percent,
    }),
  ),
  /** The newest first. */
  assignments: z.array(
    refSchema.extend({
      classNumber: count.nullable(),
      handedIn: count,
      /** Of those who handed in, `null` for an assignment without tests. */
      allTestsPassed: percent,
      average: mark,
    }),
  ),
  /** By name. Empty for a course without them, and inside of one. */
  sections: z.array(
    z.object({
      /** `null` for students without a section. */
      name: z.string().nullable(),
      students: count,
      attendance: percent,
      handedIn: percent,
      toMark: count,
    }),
  ),
  /** By name. `null` for a mentor, who sees only the own group. */
  mentors: z
    .array(
      z.object({
        person: personSchema,
        students: count,
        inLastClass: percent,
        handedIn: percent,
        toMark: count,
      }),
    )
    .nullable(),
});

export const reportStudentSchema = z.object({
  person: personSchema,
  mentor: personSchema.nullable(),
  section: z.string().nullable(),
  attended: count,
  held: count,
  handedIn: count,
  work: count,
  average: mark,
  /** The sum of the marks, `null` while nothing is marked. */
  points: count.nullable(),
  /** The last sign-in, class or hand-in. */
  lastHere: z.date().nullable(),
});

export const reportStudentsSchema = z.object({
  items: z.array(reportStudentSchema),
  total: count,
  counts: z.record(z.enum(REPORT_GROUPS), count),
});

export const oneStudentSchema = reportStudentSchema.extend({
  assignments: z.array(
    refSchema.extend({
      classNumber: count.nullable(),
      handedInAt: z.date().nullable(),
      hasStarted: z.boolean(),
      mark: z
        .object({ score: z.number(), maxScore: z.number().nullable() })
        .nullable(),
      tests: z.object({ passed: count, total: count }).nullable(),
    }),
  ),
  missed: z.array(
    z.object({
      id: z.string(),
      number: count.nullable(),
      title: z.string(),
      heldAt: z.date(),
      /** `null` for a class without one. */
      openedRecording: z.boolean().nullable(),
    }),
  ),
});

/** As staff write it, the same for every course of it. */
export const departmentSchema = z.string().trim().min(1).max(100);

export const departmentReportSchema = z.object({
  /** Each one once. */
  students: count,
  attendance: percent,
  handedIn: percent,
  toMark: count,
  /** In their order, courses without a semester at the end. */
  semesters: z.array(
    z.object({
      semester: count.nullable(),
      students: count,
      /** By name. */
      courses: z.array(
        refSchema.extend({
          image: z.string().nullable(),
          teacher: personSchema,
          students: count,
          attendance: percent,
          handedIn: percent,
          toMark: count,
        }),
      ),
    }),
  ),
});

export const DEPARTMENT_GROUPS = ["ALL", "NOT_HERE", "LOW"] as const;

export const departmentStudentsInput = paginationSchema.extend({
  department: departmentSchema,
  group: z.enum(DEPARTMENT_GROUPS).default("ALL"),
  search: z.string().trim().max(100).default(""),
});

export const departmentStudentSchema = z.object({
  person: personSchema,
  /** The course of the latest semester. */
  courseId: z.string(),
  semester: count.nullable(),
  section: z.string().nullable(),
  /** Over all courses. */
  attended: count,
  held: count,
  lastHere: z.date().nullable(),
});

export const departmentStudentsSchema = z.object({
  items: z.array(departmentStudentSchema),
  total: count,
  counts: z.record(z.enum(DEPARTMENT_GROUPS), count),
});

/** What to write to a mentor about the own group. */
export const mentorGroupSchema = z.object({
  needs: mentorNeedsSchema.shape.items,
  /** Handed in lately and without a mark. */
  toMark: count,
  since: z.date().nullable(),
  /** The old pile. */
  older: count,
  mobile: z.string().nullable(),
});

/** Everybody at once, for a file. */
export const reportFileSchema = z.array(reportStudentSchema);

export type CourseReport = z.infer<typeof courseReportSchema>;
export type ReportStudent = z.infer<typeof reportStudentSchema>;
export type StudentSort = z.infer<typeof studentSortSchema>;
export type ReportStudents = z.infer<typeof reportStudentsSchema>;
export type ReportStudentsInput = z.output<typeof reportStudentsInput>;
export type Department = z.infer<typeof departmentReportSchema>;
export type DepartmentStudent = z.infer<typeof departmentStudentSchema>;
export type DepartmentStudents = z.infer<typeof departmentStudentsSchema>;
export type DepartmentStudentsInput = z.output<typeof departmentStudentsInput>;
export type MentorGroup = z.infer<typeof mentorGroupSchema>;
export type OneStudent = z.infer<typeof oneStudentSchema>;
