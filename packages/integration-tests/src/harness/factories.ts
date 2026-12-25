import { randomBytes } from "node:crypto";
import { hash } from "bcryptjs";

import type {
  Attachment,
  Class,
  Course,
  EnrolledUsers,
  Organization,
  pointCategory,
  Prisma,
  Role,
  User,
} from "@tutly/db";
import { db } from "@tutly/db";

export type Marks = Partial<Record<pointCategory, number>>;

export const uid = () => randomBytes(5).toString("hex").toUpperCase();

export function createOrganization(
  data: Partial<Prisma.OrganizationUncheckedCreateInput> = {},
) {
  const id = uid();
  return db.organization.create({
    data: {
      name: `Org ${id}`,
      orgCode: `org-${id}`,
      status: "ACTIVE",
      ...data,
    },
  });
}

export interface NewUser
  extends Partial<Omit<Prisma.UserUncheckedCreateInput, "role">> {
  role?: Role;
  /** Stored as a bcrypt hash, the format existing accounts already have. */
  password?: string;
}

export async function setPassword(user: Pick<User, "id">, password: string) {
  await db.account.create({
    data: {
      accountId: user.id,
      userId: user.id,
      providerId: "credential",
      password: await hash(password, 4),
    },
  });
}

export async function createUser(
  organization: Pick<Organization, "id"> | null,
  { password, role = "STUDENT", ...data }: NewUser = {},
) {
  const id = uid();
  const user = await db.user.create({
    data: {
      name: `${role} ${id}`,
      username: `${role}_${id}`,
      email: `${id.toLowerCase()}@example.test`,
      role,
      organizationId: organization?.id ?? null,
      ...data,
    },
  });
  if (password) await setPassword(user, password);
  return user;
}

export type TestUser = Awaited<ReturnType<typeof createUser>>;

/** The creator is enrolled too, as `courses.createCourse` does. */
export function createCourse(
  createdBy: Pick<User, "id" | "username">,
  data: Partial<Prisma.CourseUncheckedCreateInput> = {},
) {
  return db.course.create({
    data: {
      title: `Course ${uid()}`,
      isPublished: true,
      createdById: createdBy.id,
      enrolledUsers: { create: { username: createdBy.username } },
      ...data,
    },
  });
}

export function enroll(
  user: Pick<User, "username">,
  course: Pick<Course, "id">,
  mentor?: Pick<User, "username"> | null,
) {
  return db.enrolledUsers.create({
    data: {
      username: user.username,
      courseId: course.id,
      mentorUsername: mentor?.username ?? null,
    },
  });
}

export function createClass(
  course: Pick<Course, "id">,
  data: { title?: string; createdAt?: Date } = {},
) {
  return db.class.create({
    data: {
      title: `Class ${uid()}`,
      course: { connect: { id: course.id } },
      video: {
        create: {
          videoLink: "https://www.youtube.com/watch?v=test",
          videoType: "YOUTUBE",
        },
      },
      ...data,
    },
  });
}

export function createAssignment(
  cls: Pick<Class, "id" | "courseId">,
  data: Partial<Prisma.AttachmentUncheckedCreateInput> = {},
) {
  return db.attachment.create({
    data: {
      title: `Assignment ${uid()}`,
      attachmentType: "ASSIGNMENT",
      submissionMode: "EXTERNAL_LINK",
      maxSubmissions: 1,
      classId: cls.id,
      courseId: cls.courseId,
      ...data,
    },
  });
}

export function createSubmission(
  enrollment: Pick<EnrolledUsers, "id">,
  assignment: Pick<Attachment, "id">,
  marks: Marks = {},
) {
  return db.submission.create({
    data: {
      enrolledUserId: enrollment.id,
      attachmentId: assignment.id,
      status: "SUBMITTED",
      submissionLink: "https://example.test/work",
      points: {
        create: Object.entries(marks).map(([category, score]) => ({
          category: category as pointCategory,
          score,
        })),
      },
    },
  });
}

/** One organisation with a course, its staff, two students and an assignment. */
export async function createClassroom() {
  const organization = await createOrganization();
  const [instructor, mentor, otherMentor, student, classmate, outsider] =
    await Promise.all([
      createUser(organization, { role: "INSTRUCTOR" }),
      createUser(organization, { role: "MENTOR" }),
      createUser(organization, { role: "MENTOR" }),
      createUser(organization),
      createUser(organization),
      createUser(organization),
    ]);
  const course = await createCourse(instructor);
  await enroll(mentor, course);
  await enroll(otherMentor, course);
  const enrollment = await enroll(student, course, mentor);
  const classmateEnrollment = await enroll(classmate, course, otherMentor);
  const cls = await createClass(course);
  const assignment = await createAssignment(cls);

  return {
    organization,
    instructor,
    /** Mentors `student` only. */
    mentor,
    /** Mentors `classmate` only. */
    otherMentor,
    student,
    classmate,
    /** Same organisation, not enrolled. */
    outsider,
    course,
    enrollment,
    classmateEnrollment,
    cls,
    assignment,
  };
}

export type Classroom = Awaited<ReturnType<typeof createClassroom>>;
