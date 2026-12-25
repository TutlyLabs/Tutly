import { randomUUID } from "node:crypto";

import type { Act } from "@tutly/api/lib/engagement/record-act";
import type { SessionUser } from "@tutly/auth/session";
import type { pointCategory, Role, VideoType } from "@tutly/db";
import type { DayKey, EngagementFeature } from "@tutly/utils/engagement";
import { createCaller } from "@tutly/api";
import { activeDaysOf } from "@tutly/api/lib/engagement/activity";
import { handleAct } from "@tutly/api/lib/engagement/handle-act";
import { db } from "@tutly/db";
import { Prisma } from "@tutly/db/client";
import { addDays } from "@tutly/utils/engagement";

export interface Person {
  id: string;
  username: string;
  name: string;
  organizationId: string | null;
}

/** India time, e.g. `ist("2026-12-14", "18:30")`. */
export const ist = (day: DayKey, time = "12:00") =>
  new Date(`${day}T${time}:00+05:30`);

/** A college with one course and its own feature switches. */
export async function createWorld() {
  const tag = () => randomUUID().slice(0, 8);

  const addOrganization = () =>
    db.organization.create({
      data: { name: "College", orgCode: tag(), status: "ACTIVE" },
      select: { id: true },
    });

  const addPerson = (
    role: Role,
    organizationId: string | null,
    name = `${role} ${tag()}`,
  ): Promise<Person> =>
    db.user.create({
      data: { name, username: `${role}-${tag()}`, role, organizationId },
      select: { id: true, username: true, name: true, organizationId: true },
    });

  const addCourse = (
    owner: Person,
    data: Partial<Prisma.CourseUncheckedCreateInput> = {},
  ) =>
    db.course.create({
      data: {
        title: `Course ${tag()}`,
        createdById: owner.id,
        isPublished: true,
        startDate: ist("2026-06-01"),
        ...data,
      },
      select: { id: true },
    });

  const enrol = (person: Person, courseId: string, mentor?: Person) =>
    db.enrolledUsers.create({
      data: {
        username: person.username,
        courseId,
        mentorUsername: mentor?.username ?? null,
        startDate: ist("2026-06-01"),
      },
    });

  const switchOn = async (
    keys: EngagementFeature[],
    place: { courseId: string } | { organizationId: string },
    on = true,
  ) => {
    for (const key of keys) {
      await db.featureFlag.upsert({
        where: { key },
        create: { key, enabled: true },
        update: { enabled: true },
      });
      // One statement, because other files switch their own courses meanwhile.
      const [column, id] =
        "courseId" in place
          ? ([Prisma.sql`"courseIds"`, place.courseId] as const)
          : ([Prisma.sql`"organizationIds"`, place.organizationId] as const);
      const others = Prisma.sql`array_remove(${column}, ${id})`;
      await db.$executeRaw`
        update "FeatureFlag" set ${column} =
          ${on ? Prisma.sql`array_append(${others}, ${id})` : others}
        where key = ${key}`;
    }
  };

  const organization = await addOrganization();
  const instructor = await addPerson("INSTRUCTOR", organization.id);
  const course = await addCourse(instructor);

  const addClass = (
    startTime: Date,
    {
      courseId = course.id,
      videoType = "DRIVE",
    }: { courseId?: string; videoType?: VideoType } = {},
  ) =>
    db.class.create({
      data: {
        title: `Class ${tag()}`,
        startTime,
        createdAt: startTime,
        course: { connect: { id: courseId } },
        video: {
          create: { videoType, videoLink: "https://example.test/video" },
        },
      },
      select: { id: true, videoId: true, title: true },
    });

  return {
    organizationId: organization.id,
    courseId: course.id,
    instructor,
    addOrganization,
    addPerson,
    addCourse,
    enrol,
    switchOn,

    addStudent: async (
      options: { courseId?: string; mentor?: Person; name?: string } = {},
    ) => {
      const student = await addPerson("STUDENT", organization.id, options.name);
      await enrol(student, options.courseId ?? course.id, options.mentor);
      return student;
    },

    addClass,

    /** One class a week, because a week without any pauses a streak. */
    teachWeekly: async (from: DayKey, until: DayKey) => {
      for (let day = from; day <= until; day = addDays(day, 7))
        await addClass(ist(day, "08:00"));
    },

    attend: (person: Person, classId: string, attended = true) =>
      db.attendance.upsert({
        where: { username_classId: { username: person.username, classId } },
        create: { username: person.username, classId, attended },
        update: { attended },
      }),

    addWork: (
      dueDate: Date | null = null,
      data: Partial<Prisma.AttachmentUncheckedCreateInput> = {},
    ) =>
      db.attachment.create({
        data: {
          title: `Work ${tag()}`,
          attachmentType: "ASSIGNMENT",
          courseId: course.id,
          dueDate,
          ...data,
        },
        select: { id: true, title: true },
      }),

    submit: async (
      person: Person,
      attachmentId: string,
      submissionDate: Date,
    ) => {
      const enrolment = await db.enrolledUsers.findFirstOrThrow({
        where: { username: person.username },
      });
      return db.submission.create({
        data: {
          attachmentId,
          enrolledUserId: enrolment.id,
          status: "SUBMITTED",
          submissionDate,
        },
        select: { id: true },
      });
    },

    mark: (
      submissionId: string,
      score: number,
      options: {
        maxScore?: number;
        source?: string;
        category?: pointCategory;
      } = {},
    ) => {
      const { category = "OTHER", maxScore = 10, source = null } = options;
      const data = { score, maxScore, source };
      return db.point.upsert({
        where: { submissionId_category: { submissionId, category } },
        create: { submissionId, category, ...data },
        update: data,
      });
    },

    /** An act as the server would record it at that moment. */
    act: (act: Act, at: Date) => handleAct(db, { ...act, at }),

    awards: async (person: Person) => {
      const rows = await db.pointEvent.findMany({
        where: { userId: person.id },
        orderBy: [{ kind: "asc" }, { refId: "asc" }, { revision: "asc" }],
        select: { kind: true, points: true, day: true },
      });
      return rows.map(({ kind, points, day }) => `${day} ${kind} ${points}`);
    },

    activeDays: async (person: Person) => {
      const days = await activeDaysOf(db, person.id, "9999-12-31");
      return days.map(({ day, kinds }) => `${day} ${kinds.join("+")}`);
    },
  };
}

export type World = Awaited<ReturnType<typeof createWorld>>;

/** Calls procedures as someone, without building a web session first. */
export const callAs = (person: Person, role: Role = "STUDENT") =>
  createCaller({
    db,
    session: {
      user: { ...person, role, adminForCourses: [] } as unknown as SessionUser,
      session: null,
    },
    token: null,
    source: "integration-tests",
    headers: new Headers(),
    authMethod: "session",
  });
