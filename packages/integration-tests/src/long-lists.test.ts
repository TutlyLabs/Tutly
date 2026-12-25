import { beforeAll, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import {
  createClassroom,
  createSubmission,
  createUser,
  enroll,
} from "./harness/factories";
import { as } from "./harness/session";

interface Page {
  page: number;
  limit: number;
}

interface Listed {
  items: { username: string }[];
  total: number;
  totalPages: number;
}

/** Equal marks and attendance, so only the order can keep people apart. */
describe("a list with several pages", () => {
  let room: Classroom;
  let instructor: Api;
  let student: Api;
  let everyone: string[];
  let group: string[];

  beforeAll(async () => {
    room = await createClassroom();
    [instructor, student] = await Promise.all([
      as(room.instructor),
      as(room.student),
    ]);
    const others = await Promise.all(
      Array.from({ length: 5 }, () => createUser(room.organization)),
    );
    const enrollments = await Promise.all(
      others.map((user) => enroll(user, room.course, room.mentor)),
    );
    group = [room.student, ...others].map(({ username }) => username);
    everyone = [...group, room.classmate.username];

    await Promise.all(
      [room.enrollment, room.classmateEnrollment, ...enrollments].map(
        (enrollment) =>
          createSubmission(enrollment, room.assignment, { STYLING: 5 }),
      ),
    );
    await db.attendance.createMany({
      data: everyone.map((username) => ({
        username,
        classId: room.cls.id,
        attended: true,
        attendedDuration: 60,
      })),
    });
  });

  const courseId = () => room.course.id;

  it.each<[string, () => string[], (page: Page) => Promise<Listed>]>([
    [
      "the attendance of a class",
      () => everyone,
      (page) =>
        instructor.attendances.listClassAttendance({
          ...page,
          classId: room.cls.id,
          sort: "duration",
        }),
    ],
    [
      "the overall attendance",
      () => everyone,
      (page) =>
        instructor.attendances.listOverallAttendance({
          ...page,
          sort: "percentage",
        }),
    ],
    [
      "the course report",
      () => everyone,
      (page) =>
        instructor.report.listReport({
          ...page,
          courseId: courseId(),
          sort: "score",
        }),
    ],
    [
      "the course ranking",
      () => everyone,
      (page) =>
        instructor.leaderboard.getCourseRanking({
          ...page,
          courseId: courseId(),
        }),
    ],
    [
      "the ranking of a student's group",
      () => group,
      (page) =>
        student.leaderboard.getGroupRanking({ ...page, courseId: courseId() }),
    ],
    [
      "the students in the statistics",
      () => everyone,
      (page) =>
        instructor.statistics.listMentees({ ...page, courseId: courseId() }),
    ],
  ])("has everyone exactly once: %s", async (_label, expected, list) => {
    const limit = 3;
    const { total, totalPages } = await list({ page: 1, limit });
    expect(total).toBe(expected().length);
    expect(totalPages).toBe(Math.ceil(total / limit));

    const listed: string[] = [];
    for (let page = 1; page <= totalPages; page++) {
      const { items } = await list({ page, limit });
      expect(items.length).toBeLessThanOrEqual(limit);
      listed.push(...items.map(({ username }) => username));
    }
    expect(listed.sort()).toEqual(expected().sort());
  });
});
