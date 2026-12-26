import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import {
  createAssignment,
  createClass,
  createClassroom,
  createSubmission,
} from "./harness/factories";
import { as } from "./harness/session";

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

let room: Classroom;
let instructor: Api["reports"];
let mentor: Api["reports"];
let courseId: string;

beforeEach(async () => {
  room = await createClassroom();
  courseId = room.course.id;
  instructor = (await as(room.instructor)).reports;
  mentor = (await as(room.mentor)).reports;
  await db.class.update({
    where: { id: room.cls.id },
    data: { createdAt: daysAgo(30), title: "session-1" },
  });
  await db.enrolledUsers.updateMany({
    where: { courseId },
    data: { startDate: daysAgo(60) },
  });
  await db.user.updateMany({
    where: { id: { in: [room.student.id, room.classmate.id] } },
    data: { lastSeen: null },
  });
});

const attend = (cls: { id: string }, there: TestUser[], away: TestUser[]) =>
  db.attendance.createMany({
    data: [...there, ...away].map((user) => ({
      username: user.username,
      classId: cls.id,
      attended: there.includes(user),
      attendedDuration: there.includes(user) ? 60 : 0,
    })),
  });

const handIn = async (
  enrolment: { id: string },
  assignment: { id: string },
  days: number,
  marks = {},
  tests?: [passed: number, total: number],
) => {
  const { id } = await createSubmission(enrolment, assignment, marks);
  await db.submission.update({
    where: { id },
    data: { submissionDate: daysAgo(days) },
  });
  if (tests) {
    await db.submissionTestRun.create({
      data: {
        submissionId: id,
        assignmentId: assignment.id,
        visiblePassed: tests[0],
        visibleTotal: tests[1],
      },
    });
  }
};

/** Two classes with a report and one without, two assignments. */
async function fill() {
  const [second, third] = await Promise.all([
    createClass(room.course, { title: "session-2", createdAt: daysAgo(20) }),
    createClass(room.course, { title: "session-3", createdAt: daysAgo(3) }),
  ]);
  await attend(room.cls, [room.student, room.classmate], []);
  await attend(second, [room.student], [room.classmate]);
  const later = await createAssignment(second, { title: "Later" });
  await handIn(room.enrollment, room.assignment, 25, { OTHER: 6 }, [3, 3]);
  await handIn(room.enrollment, room.assignment, 24, { OTHER: 9 }, [2, 3]);
  await handIn(room.classmateEnrollment, room.assignment, 25, {}, [3, 3]);
  await handIn(room.enrollment, later, 2);
  return { second, third, later };
}

describe("the report of a course", () => {
  it("counts everything from the same work", async () => {
    const { second, third, later } = await fill();
    const report = await instructor.course({ courseId });
    expect(report).toMatchObject({
      students: 2,
      // Three of four places, and three of four hand-ins.
      attendance: 75,
      handedIn: 75,
      classes: [
        { id: room.cls.id, number: 1, present: 100 },
        { id: second.id, number: 2, present: 50 },
        // No report is not the same as nobody there.
        { id: third.id, number: 3, present: null },
      ],
      assignments: [
        {
          id: later.id,
          classNumber: 2,
          handedIn: 1,
          allTestsPassed: null,
          average: null,
        },
        {
          id: room.assignment.id,
          classNumber: 1,
          handedIn: 2,
          // The latest run of the student failed one test.
          allTestsPassed: 50,
          average: 9,
        },
      ],
    });
    const groups = Object.fromEntries(
      report.mentors!.map(({ person, ...group }) => [person.id, group]),
    );
    expect(groups).toEqual({
      [room.mentor.id]: {
        students: 1,
        inLastClass: 100,
        handedIn: 100,
        toMark: 1,
      },
      [room.otherMentor.id]: {
        students: 1,
        inLastClass: 0,
        handedIn: 50,
        toMark: 1,
      },
    });
    expect(report.toMark).toBe(2);
  });

  it("is empty for a course without anything, not zero", async () => {
    await db.attachment.deleteMany({ where: { classId: room.cls.id } });
    expect(await instructor.course({ courseId })).toMatchObject({
      attendance: null,
      handedIn: null,
      assignments: [],
    });
  });

  it("shows a mentor the own group only", async () => {
    await fill();
    expect(await mentor.course({ courseId })).toMatchObject({
      students: 1,
      attendance: 100,
      handedIn: 100,
      toMark: 1,
      mentors: null,
    });
    const { items } = await mentor.students({ courseId });
    expect(items.map(({ person }) => person.id)).toEqual([room.student.id]);
    await expectDenied(
      mentor.student({ courseId, username: room.classmate.username }),
    );
  });

  it("is closed to students and to other colleges", async () => {
    const other = (await as((await createClassroom()).instructor)).reports;
    const student = (await as(room.student)).reports;
    for (const api of [other, student]) {
      await expectDenied(api.course({ courseId }));
      await expectDenied(api.students({ courseId }));
      await expectDenied(
        api.student({ courseId, username: room.classmate.username }),
      );
    }
  });
});

describe("the table of students", () => {
  it("has groups, a search and pages", async () => {
    await fill();
    const all = await instructor.students({ courseId, limit: 1 });
    expect(all.items).toHaveLength(1);
    expect(all).toMatchObject({
      total: 2,
      // The classmate was last there 25 days ago, with a hand-in.
      counts: { ALL: 2, NOT_HERE: 1, NOTHING_HANDED_IN: 0 },
    });
    const { items } = await instructor.students({
      courseId,
      group: "NOT_HERE",
    });
    expect(items).toMatchObject([
      {
        person: { id: room.classmate.id },
        mentor: { id: room.otherMentor.id },
        attended: 1,
        held: 2,
        handedIn: 1,
        work: 2,
        average: null,
        points: 0,
      },
    ]);
    const search = room.student.username.toUpperCase();
    expect((await instructor.students({ courseId, search })).total).toBe(1);
    const mentorUsername = room.mentor.username;
    expect(
      (await instructor.students({ courseId, mentorUsername })).counts.ALL,
    ).toBe(1);
  });
});

describe("one student", () => {
  it("has the work and the missed classes", async () => {
    const { second, later } = await fill();
    await db.videoProgress.create({
      data: {
        userId: room.classmate.id,
        videoId: second.videoId,
        positionSec: 0,
      },
    });
    const { username } = room.classmate;
    expect(await instructor.student({ courseId, username })).toMatchObject({
      person: { id: room.classmate.id },
      attended: 1,
      held: 2,
      assignments: [
        { id: later.id, handedInAt: null, hasStarted: false, mark: null },
        {
          id: room.assignment.id,
          classNumber: 1,
          handedInAt: expect.any(Date) as Date,
          mark: null,
          tests: { passed: 3, total: 3 },
        },
      ],
      missed: [{ id: second.id, number: 2, openedRecording: true }],
    });
  });
});

describe("what to write to a mentor", () => {
  it("has who needs somebody, the open work and the number", async () => {
    const { username } = room.otherMentor;
    await db.user.update({
      where: { username },
      data: { mobile: "9000000001" },
    });
    const more = await Promise.all(
      [9, 8, 7].map((days) =>
        createClass(room.course, { createdAt: daysAgo(days) }),
      ),
    );
    await attend(room.cls, [room.student, room.classmate], []);
    for (const cls of more) await attend(cls, [room.student], [room.classmate]);
    await handIn(room.classmateEnrollment, room.assignment, 5);
    await handIn(room.classmateEnrollment, room.assignment, 40);

    expect(await instructor.mentor({ courseId, username })).toMatchObject({
      needs: [
        {
          person: { id: room.classmate.id },
          reasons: [{ kind: "MISSED", inARow: 3 }],
        },
      ],
      toMark: 1,
      since: expect.any(Date) as Date,
      older: 1,
      mobile: "9000000001",
    });
    const own = { courseId, username: room.mentor.username };
    expect(await instructor.mentor(own)).toMatchObject({
      needs: [],
      toMark: 0,
      older: 0,
    });
  });

  it("is only for those who run the course, about its mentors", async () => {
    const other = await createClassroom();
    const { username } = room.mentor;
    await expectDenied(mentor.mentor({ courseId, username }));
    await expectDenied(
      (await as(other.instructor)).reports.mentor({ courseId, username }),
    );
    await expectDenied(
      instructor.mentor({ courseId, username: other.mentor.username }),
    );
  });
});

describe("the sections of a course", () => {
  const putIn = (section: string, user: TestUser) =>
    db.enrolledUsers.updateMany({
      where: { courseId, username: user.username },
      data: { section },
    });

  it("have their own numbers, by name, and leave nobody out", async () => {
    await fill();
    expect((await instructor.course({ courseId })).sections).toEqual([]);
    await putIn("B", room.student);
    const all = await instructor.course({ courseId });
    const own = { students: 1, attendance: 100, handedIn: 100, toMark: 1 };
    const other = { students: 1, attendance: 50, handedIn: 50, toMark: 1 };
    expect(all.sections).toEqual([
      { name: "B", ...own },
      { name: null, ...other },
    ]);
    await putIn("A", room.classmate);
    const { sections } = await instructor.course({ courseId });
    expect(sections.map(({ name }) => name)).toEqual(["A", "B"]);

    const section = await instructor.course({ courseId, section: "B" });
    expect(section).toMatchObject({ ...own, sections: [] });
    expect(section.classes.map(({ present }) => present)).toEqual([
      100,
      100,
      null,
    ]);
    expect(section.mentors).toHaveLength(1);
    const { items } = await instructor.students({ courseId, section: "A" });
    expect(items).toMatchObject([
      { person: { id: room.classmate.id }, section: "A" },
    ]);
    expect(await instructor.file({ courseId, section: "B" })).toHaveLength(1);
  });

  it("never open the group of another mentor", async () => {
    await putIn("A", room.classmate);
    const { items } = await mentor.students({ courseId, section: "A" });
    expect(items).toEqual([]);
    expect(await mentor.course({ courseId, section: "A" })).toMatchObject({
      students: 0,
      toMark: 0,
    });
    const [course] = await (await as(room.mentor)).staffCourses.list();
    expect(course?.sections).toEqual([]);
  });
});
