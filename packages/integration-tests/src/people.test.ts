import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied, expectError } from "./harness/expect";
import {
  createClassroom,
  createSubmission,
  createUser,
  enroll,
} from "./harness/factories";
import { as } from "./harness/session";

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

let room: Classroom;
let instructor: Api;
let mentor: Api;

const seen = (user: { id: string }, lastSeen: Date | null) =>
  db.user.update({ where: { id: user.id }, data: { lastSeen } });

beforeEach(async () => {
  room = await createClassroom();
  instructor = await as(room.instructor);
  mentor = await as(room.mentor);
});

describe("the people of a course", () => {
  it("come with their mentor and when they were last here", async () => {
    const lost = await createUser(room.organization);
    await enroll(lost, room.course);
    await seen(lost, null);
    await seen(room.student, daysAgo(40));
    await seen(room.classmate, daysAgo(40));
    await createSubmission(room.classmateEnrollment, room.assignment);

    const input = { courseId: room.course.id };
    const all = await instructor.people.course(input);
    expect(all.counts).toEqual({ all: 3, withoutMentor: 1, away: 1, never: 1 });
    const groups = await Promise.all(
      (["withoutMentor", "away", "never"] as const).map((group) =>
        instructor.people.course({ ...input, group }),
      ),
    );
    expect(groups.map(({ items }) => items.map((i) => i.person.id))).toEqual([
      [lost.id],
      [room.student.id],
      [lost.id],
    ]);
    expect(
      all.items.find(({ person }) => person.id === room.classmate.id),
    ).toMatchObject({ mentor: { id: room.otherMentor.id } });
    const found = await instructor.people.course({
      ...input,
      search: lost.username.toLowerCase(),
    });
    expect(found).toMatchObject({ total: 1, counts: { all: 3 } });
  });

  it("are only the own group for a mentor", async () => {
    const input = { courseId: room.course.id };
    const own = await mentor.people.course(input);
    expect(own.items.map(({ person }) => person.id)).toEqual([room.student.id]);
    expect(own.counts.all).toBe(1);
    await expectDenied(mentor.people.mentors(input));
    await expectDenied(mentor.people.withoutMentor(input));
    await expectDenied(mentor.people.everybody({}));
  });

  it("get their mentors in one go, and all or none", async () => {
    const input = { courseId: room.course.id };
    const lost = await createUser(room.organization);
    await enroll(lost, room.course);
    expect(await instructor.people.withoutMentor(input)).toMatchObject([
      { id: lost.id },
    ]);
    await instructor.people.setMentors({
      ...input,
      students: [
        { username: lost.username, mentorUsername: room.mentor.username },
        { username: room.student.username, mentorUsername: null },
      ],
    });
    expect(await instructor.people.withoutMentor(input)).toMatchObject([
      { id: room.student.id },
    ]);
    expect(await instructor.people.mentors(input)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          person: expect.objectContaining({ id: room.mentor.id }),
          students: 1,
        }),
      ]),
    );
    await expectError(
      instructor.people.setMentors({
        ...input,
        students: [
          { username: lost.username, mentorUsername: null },
          { username: room.outsider.username, mentorUsername: null },
        ],
      }),
      "NOT_FOUND",
    );
    expect((await instructor.people.withoutMentor(input)).length).toBe(1);
    // A student cannot look after others.
    await expectError(
      instructor.people.setMentors({
        ...input,
        students: [
          {
            username: lost.username,
            mentorUsername: room.classmate.username,
          },
        ],
      }),
      "NOT_FOUND",
    );
  });
});

describe("everybody", () => {
  it("is the whole college, with or without a course", async () => {
    const { items, counts } = await instructor.people.everybody({});
    expect(counts).toEqual({ all: 6, mentors: 2, withoutCourse: 1 });
    expect(
      items.find(({ person }) => person.id === room.student.id),
    ).toMatchObject({ courses: [{ id: room.course.id }], role: "STUDENT" });
    const without = await instructor.people.everybody({
      group: "withoutCourse",
    });
    expect(without.items.map(({ person }) => person.id)).toEqual([
      room.outsider.id,
    ]);
  });

  it("never shows another college", async () => {
    const other = await createClassroom();
    const elsewhere = await as(other.instructor);
    const { items } = await elsewhere.people.everybody({ limit: 100 });
    expect(items.map(({ person }) => person.id)).not.toContain(room.student.id);
    await expectDenied(elsewhere.people.course({ courseId: room.course.id }));
    await expectDenied(
      elsewhere.people.setMentors({
        courseId: room.course.id,
        students: [{ username: room.student.username, mentorUsername: null }],
      }),
    );
  });
});
