import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import {
  createAssignment,
  createClassroom,
  createOrganization,
  createSubmission,
  createUser,
  enroll,
} from "./harness/factories";
import { as } from "./harness/session";

let room: Classroom;
let instructor: Api;
let student: Api;

beforeEach(async () => {
  room = await createClassroom();
  [instructor, student] = await Promise.all([
    as(room.instructor),
    as(room.student),
  ]);
});

describe("the people of a course", () => {
  const list = async (
    input: Partial<
      Parameters<typeof instructor.courses.listCourseUsers>[0]
    > = {},
  ) => {
    const { items, total } = await instructor.courses.listCourseUsers({
      courseId: room.course.id,
      ...input,
    });
    return { total, names: items.map(({ username }) => username) };
  };

  it("are listed per tab, with mentors before students", async () => {
    await createUser(await createOrganization());
    const mentors = [room.mentor.username, room.otherMentor.username].sort();
    const students = [room.student.username, room.classmate.username].sort();
    expect(await list()).toEqual({
      total: 5,
      names: [...mentors, ...students, room.instructor.username],
    });
    expect((await list({ tab: "not-enrolled" })).names).toEqual([
      room.outsider.username,
    ]);
    expect((await list({ tab: "mentors" })).names).toEqual(mentors);
    expect((await list({ tab: "all" })).total).toBe(6);
    expect(
      await instructor.courses.getCourseUserSummary({
        courseId: room.course.id,
      }),
    ).toEqual({
      counts: { all: 6, enrolled: 5, mentors: 2, "not-enrolled": 1 },
      mentors,
    });
  });

  it("are searched, paged and listed once", async () => {
    await enroll(room.student, room.course, room.otherMentor);
    const search = room.student.username.toLowerCase();
    expect(await list({ search })).toEqual({
      total: 1,
      names: [room.student.username],
    });
    const pages = [
      ...(await list({ limit: 3 })).names,
      ...(await list({ limit: 3, page: 2 })).names,
    ];
    expect(pages).toEqual((await list()).names);
  });

  it("are for the instructor of the course only", async () => {
    const courseId = room.course.id;
    await expectDenied(student.courses.listCourseUsers({ courseId }));
    await expectDenied(
      (await as(room.mentor)).courses.getCourseUserSummary({ courseId }),
    );
    const stranger = await createUser(await createOrganization(), {
      role: "INSTRUCTOR",
    });
    await expectDenied(
      (await as(stranger)).courses.listCourseUsers({ courseId }),
    );
  });
});

it("leaves a student without a mentor when none is chosen", async () => {
  await instructor.courses.updateMentor({
    courseId: room.course.id,
    username: room.student.username,
    mentorUsername: "",
  });
  expect(
    await db.enrolledUsers.findUnique({ where: { id: room.enrollment.id } }),
  ).toMatchObject({ mentorUsername: null });
});

describe("the assignments of a course", () => {
  it("include those linked through a class, with the viewer's own work", async () => {
    const linked = await createAssignment(room.cls, { courseId: null });
    const again = await enroll(room.student, room.course, room.otherMentor);
    await createSubmission(again, linked);
    await createSubmission(room.classmateEnrollment, linked);
    const assignments = await student.attachments.getCourseAssignments({
      courseId: room.course.id,
    });
    expect(assignments).toHaveLength(2);
    expect(
      assignments.find(({ id }) => id === linked.id)?.submissions,
    ).toMatchObject([{ enrolledUserId: again.id }]);
  });

  it("can be searched while they have no class", async () => {
    await createAssignment(room.cls, { classId: null, title: "Joins" });
    await createAssignment(room.cls, { classId: null, title: "Indexes" });
    const { items, total } =
      await instructor.attachments.listUnlinkedAssignments({
        courseId: room.course.id,
        search: "join",
      });
    expect(total).toBe(1);
    expect(items).toMatchObject([{ title: "Joins" }]);
  });
});
