import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import {
  createClassroom,
  createSubmission,
  createUser,
  enroll,
} from "./harness/factories";
import { as } from "./harness/session";

let room: Classroom;
let instructor: Api["staffCourses"];
let courseId: string;

beforeEach(async () => {
  room = await createClassroom();
  courseId = room.course.id;
  instructor = (await as(room.instructor)).staffCourses;
});

const mentorOf = async ({ username }: TestUser) =>
  (
    await db.enrolledUsers.findFirstOrThrow({
      where: { courseId, username },
      select: { mentorUsername: true },
    })
  ).mentorUsername;

const chat = () =>
  db.chatGroup.create({
    data: {
      name: "Course",
      type: "COURSE",
      courseId,
      createdById: room.instructor.id,
    },
  });
const isInChat = async (groupId: string, { id: userId }: TestUser) =>
  (await db.groupMember.count({ where: { groupId, userId } })) === 1;

describe("the mentors of a course", () => {
  it("come with their students and what waits for a mark", async () => {
    await createSubmission(room.enrollment, room.assignment);
    const mentors = await instructor.mentors({ courseId });
    expect(mentors).toHaveLength(2);
    expect(
      mentors.find(({ person }) => person.id === room.mentor.id),
    ).toMatchObject({ students: 1, toMark: 1 });
    expect(
      mentors.find(({ person }) => person.id === room.otherMentor.id),
    ).toMatchObject({ students: 1, toMark: 0 });
  });

  it("are given to many students at once, and join the chat", async () => {
    const { mentor, otherMentor, student, classmate } = room;
    const { id } = await chat();
    const newcomer = await createUser(room.organization);
    await enroll(newcomer, room.course);
    const { counts } = await (
      await as(room.instructor)
    ).reports.students({ courseId, group: "NO_MENTOR" });
    expect(counts).toMatchObject({ ALL: 3, NO_MENTOR: 1 });

    await instructor.giveMentors({
      courseId,
      groups: [
        {
          mentorUsername: mentor.username,
          usernames: [classmate.username, newcomer.username],
        },
        { mentorUsername: null, usernames: [student.username] },
      ],
    });
    expect(
      await Promise.all([classmate, newcomer, student].map(mentorOf)),
    ).toEqual([mentor.username, mentor.username, null]);
    expect(await isInChat(id, mentor)).toBe(true);
    expect(await isInChat(id, otherMentor)).toBe(false);
  });

  it("change nothing when one of them is not in the course", async () => {
    const { mentor, student, classmate, outsider } = room;
    const stranger = await createUser(room.organization, { role: "MENTOR" });
    const give = (mentorUsername: string, ...users: TestUser[]) =>
      instructor.giveMentors({
        courseId,
        groups: [
          { mentorUsername, usernames: users.map((user) => user.username) },
        ],
      });
    await expectDenied(give(mentor.username, classmate, outsider));
    await expectDenied(give(stranger.username, classmate));
    // Another student is not a mentor.
    await expectDenied(give(student.username, classmate));
    expect(await mentorOf(classmate)).toBe(room.otherMentor.username);
  });
});

describe("adding people", () => {
  it("offers those of the college who are not here, without closed accounts", async () => {
    const input = { courseId, role: "STUDENT" as const };
    await createUser(room.organization, { disabledAt: new Date() });
    expect(await instructor.outsiders(input)).toMatchObject({
      items: [{ id: room.outsider.id }],
      total: 1,
    });
    const search = room.outsider.username.toLowerCase();
    expect((await instructor.outsiders({ ...input, search })).total).toBe(1);
    expect(
      (await instructor.outsiders({ ...input, search: "nobody" })).total,
    ).toBe(0);
    expect(
      (await instructor.outsiders({ ...input, role: "MENTOR" })).total,
    ).toBe(0);
  });

  it("adds each of them once, also to the chat", async () => {
    const { id } = await chat();
    const { outsider, student } = room;
    const usernames = [outsider.username, student.username];
    expect(await instructor.addPeople({ courseId, usernames })).toEqual({
      added: 1,
      usernames: [outsider.username],
    });
    expect(await instructor.addPeople({ courseId, usernames })).toEqual({
      added: 0,
      usernames: [],
    });
    expect(
      await db.enrolledUsers.count({
        where: { courseId, username: outsider.username },
      }),
    ).toBe(1);
    expect(await isInChat(id, outsider)).toBe(true);
    // Somebody who was here before keeps the mentor.
    expect(await mentorOf(student)).toBe(room.mentor.username);
  });

  it("takes nobody from another college", async () => {
    const other = await createClassroom();
    const usernames = [room.outsider.username, other.outsider.username];
    await expectDenied(instructor.addPeople({ courseId, usernames }));
    expect((await instructor.page({ courseId })).students).toBe(2);
  });
});

describe("removing somebody", () => {
  const remove = ({ username }: TestUser) =>
    instructor.removePerson({ courseId, username });

  it("takes them out of the course and its chat", async () => {
    const { id } = await chat();
    await instructor.addPeople({
      courseId,
      usernames: [room.outsider.username],
    });
    await remove(room.outsider);
    expect((await instructor.page({ courseId })).students).toBe(2);
    expect(await isInChat(id, room.outsider)).toBe(false);
  });

  it("keeps a student with work, and a mentor with students", async () => {
    await createSubmission(room.enrollment, room.assignment);
    await expect(remove(room.student)).rejects.toThrow(/work in this course/);
    await expect(remove(room.mentor)).rejects.toThrow(/another mentor first/);
    // The one who runs the course is not on the list.
    await expectDenied(remove(room.instructor));
  });
});

it("is all closed to mentors, students and other colleges", async () => {
  const other = await createClassroom();
  const { username } = room.classmate;
  for (const user of [room.mentor, room.student, other.instructor]) {
    const api = (await as(user)).staffCourses;
    await expectDenied(api.mentors({ courseId }));
    await expectDenied(api.outsiders({ courseId, role: "STUDENT" }));
    await expectDenied(api.addPeople({ courseId, usernames: [username] }));
    await expectDenied(api.removePerson({ courseId, username }));
    await expectDenied(
      api.giveMentors({
        courseId,
        groups: [{ mentorUsername: null, usernames: [username] }],
      }),
    );
  }
});

describe("sections", () => {
  const sectionOf = async ({ username }: TestUser) =>
    (
      await db.enrolledUsers.findFirstOrThrow({
        where: { courseId, username },
        select: { section: true },
      })
    ).section;

  it("are filled from rows of a sheet, and say who is not here", async () => {
    const { student, classmate } = room;
    const outsider = await createUser(room.organization);
    const result = await instructor.setSection({
      courseId,
      section: "Section A",
      lines: [
        `1\t${student.username.toUpperCase()}\tAnanya Rao`,
        outsider.username,
      ],
    });
    expect(result).toEqual({
      section: "A",
      changed: 1,
      unknown: [outsider.username],
    });
    // The same section, written in another way.
    await instructor.setSection({
      courseId,
      section: "a",
      lines: [classmate.username],
    });
    expect(await sectionOf(classmate)).toBe("A");
    for (const [typed, stored] of [
      ["section b2", "B2"],
      ["Morning", "Morning"],
      ["a", "A"],
    ] as const) {
      const lines = [classmate.username];
      await instructor.setSection({ courseId, section: typed, lines });
      expect(await sectionOf(classmate)).toBe(stored);
    }
    const [course] = await instructor.list();
    expect(course?.sections).toEqual(["A"]);

    await instructor.setSection({
      courseId,
      section: null,
      lines: [student.username],
    });
    expect(await sectionOf(student)).toBeNull();
  });

  it("are changed only by those who run the course, for its students", async () => {
    const lines = [room.student.username];
    const input = { courseId, section: "A", lines };
    const other = await createClassroom();
    for (const user of [room.mentor, room.student, other.instructor]) {
      await expectDenied((await as(user)).staffCourses.setSection(input));
    }
    await expect(
      instructor.setSection({ ...input, lines: [room.mentor.username] }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await sectionOf(room.mentor)).toBeNull();
  });
});
