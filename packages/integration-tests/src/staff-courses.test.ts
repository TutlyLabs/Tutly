import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import {
  createClass,
  createClassroom,
  createCourse,
  createSubmission,
} from "./harness/factories";
import { as } from "./harness/session";

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

let room: Classroom;
let instructor: Api["staffCourses"];
let mentor: Api["staffCourses"];

beforeEach(async () => {
  room = await createClassroom();
  instructor = (await as(room.instructor)).staffCourses;
  mentor = (await as(room.mentor)).staffCourses;
});

describe("the courses of staff", () => {
  it("come with their numbers, and say when they are over", async () => {
    const old = await createCourse(room.instructor);
    await instructor.setOver({ courseId: old.id, isOver: true });
    const courses = await instructor.list();
    expect(courses).toHaveLength(2);
    expect(courses.find(({ id }) => id === room.course.id)).toMatchObject({
      title: room.course.title,
      isOpen: true,
      isOver: false,
      classes: 1,
      students: 2,
      mentors: 2,
      ownStudents: null,
    });
    expect(courses.find(({ id }) => id === old.id)?.isOver).toBe(true);
    await instructor.setOver({ courseId: old.id, isOver: false });
    expect((await instructor.list()).every(({ isOver }) => !isOver)).toBe(true);
  });

  it("show a mentor the own group, and nothing that is not open", async () => {
    expect(await mentor.list()).toMatchObject([
      { id: room.course.id, ownStudents: 1 },
    ]);
    await db.course.update({
      where: { id: room.course.id },
      data: { isPublished: false },
    });
    expect(await mentor.list()).toEqual([]);
  });

  it("are closed to students and to other colleges", async () => {
    const student = (await as(room.student)).staffCourses;
    await expectDenied(student.list());
    await expectDenied(student.page({ courseId: room.course.id }));
    const other = (await as((await createClassroom()).instructor)).staffCourses;
    const input = { courseId: room.course.id };
    await expectDenied(other.page(input));
    await expectDenied(other.setOver({ ...input, isOver: true }));
    await expectDenied(mentor.setOver({ ...input, isOver: true }));
  });
});

describe("one course", () => {
  it("has its mentors, and what each class still needs", async () => {
    const page = await instructor.page({ courseId: room.course.id });
    expect(page).toMatchObject({
      canManage: true,
      canDelete: true,
      assignments: 1,
      classList: [
        {
          id: room.cls.id,
          number: 1,
          folder: null,
          hasRecording: true,
          hasAttendance: false,
          hasAssignment: true,
          present: null,
        },
      ],
    });
    const students = Object.fromEntries(
      page.mentorList.map(({ person, students }) => [person.id, students]),
    );
    expect(students).toEqual({ [room.mentor.id]: 1, [room.otherMentor.id]: 1 });
  });

  it("tells a mentor how many of the own group came", async () => {
    await db.attendance.createMany({
      data: [room.student, room.classmate].map(({ username }) => ({
        username,
        classId: room.cls.id,
        attended: true,
      })),
    });
    expect(await mentor.page({ courseId: room.course.id })).toMatchObject({
      canManage: false,
      canDelete: false,
      ownStudents: 1,
      classList: [{ hasAttendance: true, present: 1 }],
    });
  });
});

describe("the numbers of one class", () => {
  it("count each student once, and only work without a mark is left", async () => {
    const { cls, assignment, enrollment, classmateEnrollment } = room;
    const input = { classId: cls.id };
    expect(await instructor.classResults(input)).toEqual({
      canManage: true,
      students: 2,
      present: null,
      work: [{ id: assignment.id, handedIn: 0, toMark: 0 }],
    });

    await createSubmission(enrollment, assignment);
    await createSubmission(enrollment, assignment, { OTHER: 5 });
    await createSubmission(classmateEnrollment, assignment, { OTHER: 5 });
    await db.attendance.createMany({
      data: [
        { username: room.student.username, classId: cls.id, attended: false },
        { username: room.classmate.username, classId: cls.id, attended: true },
      ],
    });
    expect(await instructor.classResults(input)).toMatchObject({
      present: 1,
      work: [{ handedIn: 2, toMark: 1 }],
    });
    // The marking page puts this under "Older".
    await db.submission.updateMany({
      where: { attachmentId: assignment.id, points: { none: {} } },
      data: { submissionDate: daysAgo(40) },
    });
    expect((await instructor.classResults(input)).work[0]?.toMark).toBe(0);
    // Only the own student of the mentor.
    expect(await mentor.classResults(input)).toEqual({
      canManage: false,
      students: 1,
      present: 0,
      work: [{ id: assignment.id, handedIn: 1, toMark: 0 }],
    });
  });

  it("are closed to students and to other colleges", async () => {
    const input = { classId: room.cls.id };
    const student = (await as(room.student)).staffCourses;
    await expectDenied(student.classResults(input));
    const other = (await as((await createClassroom()).instructor)).staffCourses;
    await expectDenied(other.classResults(input));
  });
});

describe("the recordings of a course", () => {
  it("are the links that somebody else can close", async () => {
    const courseId = room.course.id;
    const videos = [
      {
        videoType: "DRIVE",
        videoLink: "https://drive.google.com/open?id=1xQ7bTabc-_9",
      },
      {
        videoType: "ZOOM",
        videoLink: "https://us06web.zoom.us/rec/share/kP2v",
      },
      { videoType: "DRIVE", videoLink: null },
    ] as const;
    const classes = [];
    for (const [index, video] of videos.entries()) {
      const cls = await createClass(room.course, {
        createdAt: daysAgo(-index - 1),
      });
      await db.video.update({ where: { id: cls.videoId }, data: video });
      classes.push(cls);
    }
    expect(await instructor.recordings({ courseId })).toEqual([
      {
        classId: classes[0]!.id,
        link: "https://drive.google.com/file/d/1xQ7bTabc-_9/view",
        place: "DRIVE",
      },
    ]);
    await expectDenied(mentor.recordings({ courseId }));
    const other = (await as((await createClassroom()).instructor)).staffCourses;
    await expectDenied(other.recordings({ courseId }));
  });
});

describe("moving classes to another week", () => {
  const numbered = async (course: { id: string }, folder: string) => {
    const { id } = await db.folder.create({ data: { title: folder } });
    const classes = [];
    for (const number of [51, 52]) {
      const cls = await createClass(course, {
        title: `session-${number}`,
        createdAt: daysAgo(60 - number),
      });
      classes.push(cls);
    }
    await db.class.updateMany({
      where: { id: { in: classes.map((cls) => cls.id) } },
      data: { folderId: id },
    });
    return { folderId: id, classes };
  };
  const weekOf = async (cls: { id: string }) =>
    (
      await db.class.findUniqueOrThrow({
        where: { id: cls.id },
        select: { Folder: { select: { title: true } } },
      })
    ).Folder?.title;

  it("takes the same numbers of the other batch along", async () => {
    const batch = await createCourse(room.instructor);
    const one = await numbered(room.course, "week-17");
    const two = await numbered(batch, "Week 17");
    const [first, last] = one.classes;
    const [otherFirst, otherLast] = two.classes;

    expect(
      await instructor.moveClasses({
        courseId: room.course.id,
        classIds: [last!.id],
        to: { title: "Week 18" },
        alsoIn: [batch.id],
      }),
    ).toEqual({ moved: 2 });
    expect(await Promise.all([first!, last!].map(weekOf))).toEqual([
      "week-17",
      "Week 18",
    ]);
    expect(await Promise.all([otherFirst!, otherLast!].map(weekOf))).toEqual([
      "Week 17",
      "Week 18",
    ]);

    // Back again: the weeks are found by name, and the empty ones go.
    await instructor.moveClasses({
      courseId: room.course.id,
      classIds: [last!.id],
      to: { folderId: one.folderId },
      alsoIn: [batch.id],
    });
    expect(await Promise.all([last!, otherLast!].map(weekOf))).toEqual([
      "week-17",
      "Week 17",
    ]);
    const classIds = [...one.classes, ...two.classes].map(({ id }) => id);
    const folders = await db.class.findMany({
      where: { id: { in: classIds } },
      select: { folderId: true },
      distinct: ["folderId"],
    });
    expect(folders).toHaveLength(2);
    expect(
      await db.folder.count({
        where: { title: "Week 18", Class: { none: {} } },
      }),
    ).toBe(0);
  });

  it("stays inside the courses of the instructor", async () => {
    const other = await createClassroom();
    const move = (input: object) =>
      instructor.moveClasses({
        courseId: room.course.id,
        classIds: [room.cls.id],
        to: { title: "Week 1" },
        ...input,
      });
    await expectDenied(move({ classIds: [other.cls.id] }));
    await expectDenied(move({ alsoIn: [other.course.id] }));
    const { folderId } = await numbered(other.course, "week-1");
    await expectDenied(move({ to: { folderId } }));
    expect(await weekOf(room.cls)).toBeUndefined();
  });
});
