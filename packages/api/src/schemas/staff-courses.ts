import { z } from "zod";

import { refSchema } from "./classroom";
import { classIdSchema, courseIdSchema, idSchema } from "./common";
import { personSchema } from "./home";

const count = z.number().int();

export const staffCourseSchema = refSchema.extend({
  image: z.string().nullable(),
  /** Students see it. */
  isOpen: z.boolean(),
  isOver: z.boolean(),
  classes: count,
  students: count,
  mentors: count,
  /** Of a mentor, `null` for those who run the course. */
  ownStudents: count.nullable(),
  /** Of the students the viewer sees, in the order of their names. */
  sections: z.array(z.string()),
});

export const staffClassSchema = z.object({
  id: z.string(),
  number: count.nullable(),
  title: z.string(),
  heldAt: z.date(),
  isLive: z.boolean(),
  folder: refSchema.nullable(),
  hasRecording: z.boolean(),
  hasAttendance: z.boolean(),
  hasAssignment: z.boolean(),
  /** Own students of a mentor who were there, once attendance is taken. */
  present: count.nullable(),
});

export const staffCoursePageSchema = staffCourseSchema.extend({
  canManage: z.boolean(),
  /** Only the one who created a course can delete it. */
  canDelete: z.boolean(),
  department: z.string().nullable(),
  semester: count.nullable(),
  /** Of all courses of the college, to write it the same way. */
  departments: z.array(z.string()),
  assignments: count,
  mentorList: z.array(z.object({ person: personSchema, students: count })),
  /** Coming ones too, the latest first. */
  classList: z.array(staffClassSchema),
});

export const moveClassesSchema = z.object({
  courseId: courseIdSchema,
  classIds: z.array(classIdSchema).min(1).max(200),
  /** A week that exists, or the title of a new one. */
  to: z.union([
    z.object({ folderId: idSchema }),
    z.object({ title: z.string().trim().min(1).max(100) }),
  ]),
  /** Other batches, where the classes with the same numbers move too. */
  alsoIn: z.array(courseIdSchema).max(20).default([]),
});

export type StaffCourse = z.infer<typeof staffCourseSchema>;
export type StaffCoursePage = z.infer<typeof staffCoursePageSchema>;
export type MoveClasses = z.output<typeof moveClassesSchema>;
