import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { createClassroom, createCourse, enroll } from "./harness/factories";
import { as } from "./harness/session";

let room: Classroom;
let instructor: Api;
let mentor: Api;

beforeEach(async () => {
  room = await createClassroom();
  [instructor, mentor] = await Promise.all([
    as(room.instructor),
    as(room.mentor),
  ]);
  // The same student with the same mentor in a second course.
  const second = await createCourse(room.instructor);
  await enroll(room.mentor, second);
  await enroll(room.student, second, room.mentor);
});

const names = (users: { username: string }[]) =>
  users.map(({ username }) => username);

describe("user management", () => {
  it("counts a mentee once, however many courses they share", async () => {
    const { users, totalItems } = await mentor.users.getTutorManageUsersData(
      {},
    );
    expect(names(users)).toEqual([room.student.username]);
    expect(totalItems).toBe(1);
    expect(users[0]).toMatchObject({
      courseId: room.course.id,
      mentorUsername: room.mentor.username,
    });
  });

  it("applies every filter", async () => {
    const { users, totalItems } =
      await instructor.users.getTutorManageUsersData({
        filter: [
          "role:equals:STUDENT",
          `username:contains:${room.student.username.slice(-10)}`,
        ],
      });
    expect(names(users)).toEqual([room.student.username]);
    expect(totalItems).toBe(1);
  });
});

describe("activity", () => {
  beforeEach(async () => {
    const seen = (user: { id: string }, minutesAgo: number) =>
      db.user.update({
        where: { id: user.id },
        data: { lastSeen: new Date(Date.now() - minutesAgo * 60_000) },
      });
    await seen(room.student, 0);
    await seen(room.classmate, 3 * 60);
  });

  it("counts people, most recently seen first", async () => {
    const activity = await instructor.users.getTutorActivityData({});
    const students = names(activity.users).filter(
      (name) => !name.startsWith("MENTOR"),
    );
    expect(students).toEqual([room.student.username, room.classmate.username]);
    expect(activity).toMatchObject({
      totalItems: 4,
      activeCount: 1,
      neverSeenCount: 2,
      last1hCount: 1,
      last24hCount: 2,
    });
  });

  it("filters by when someone was last seen", async () => {
    const seen = async (filter: string) => {
      const { users, totalItems } = await instructor.users.getTutorActivityData(
        { filter: [filter] },
      );
      expect(totalItems).toBe(users.length);
      return names(users);
    };
    expect(await seen("lastSeen:online:1")).toEqual([room.student.username]);
    expect(await seen("lastSeen:seen_before_hours:1")).toEqual([
      room.classmate.username,
    ]);
    expect((await seen("lastSeen:never_seen:1")).sort()).toEqual(
      [room.mentor.username, room.otherMentor.username].sort(),
    );
  });

  it("shows a mentor only their own students", async () => {
    const { users } = await mentor.users.getTutorActivityData({});
    expect(names(users)).toEqual([room.student.username]);
  });
});
