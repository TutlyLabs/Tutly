import { beforeEach, describe, expect, it } from "vitest";

import type { Prisma } from "@tutly/db";
import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import { createClassroom } from "./harness/factories";
import { as } from "./harness/session";

let room: Classroom;
let student: Api;

beforeEach(async () => {
  room = await createClassroom();
  student = await as(room.student);
});

const createChat = (
  data: Partial<Prisma.ChatGroupUncheckedCreateInput>,
  ...members: TestUser[]
) =>
  db.chatGroup.create({
    data: {
      name: "Chat",
      type: "CUSTOM",
      createdById: room.instructor.id,
      createdAt: new Date("2026-01-01T00:00:00Z"),
      ...data,
      members: {
        create: members.map(({ id }, index) => ({
          userId: id,
          role: id === room.instructor.id ? "ADMIN" : "MEMBER",
          joinedAt: new Date(2026, 0, 1 + index),
        })),
      },
    },
  });
const write = (
  groupId: string,
  by: TestUser,
  content: string,
  day: number,
  rest: Partial<Prisma.MessageUncheckedCreateInput> = {},
) =>
  db.message.create({
    data: {
      groupId,
      senderId: by.id,
      content,
      createdAt: new Date(Date.UTC(2026, 1, day)),
      ...rest,
    },
  });
const chats = async (api = student) => (await api.chat.list()).chats;

describe("the list of chats", () => {
  it("has the latest one first, with its last message and what is new", async () => {
    const { student: me, instructor, course } = room;
    const quiet = await createChat({ name: "Quiet" }, instructor, me);
    const group = await createChat(
      {
        ...{ type: "COURSE", courseId: course.id, name: "Course" },
        postingPolicy: "ADMINS_ONLY",
      },
      ...[instructor, me, room.classmate],
    );
    await write(group.id, instructor, "Welcome", 1);
    await write(group.id, me, "Hello", 2);
    await write(group.id, instructor, "x".repeat(500), 3);
    await write(group.id, instructor, "Oops", 4, { deletedAt: new Date() });

    const list = await chats();
    expect(list).toMatchObject([
      {
        ...{ id: group.id, kind: "COURSE", people: 3, unread: 2 },
        course: { id: course.id, title: course.title },
        ...{ canPost: false, isAdmin: false, person: null },
        last: { type: "TEXT", by: { id: instructor.id } },
      },
      { id: quiet.id, unread: 0, last: null, canPost: true },
    ]);
    expect(list[0]?.last?.text).toHaveLength(140);

    await student.chat.markRead({ groupId: group.id });
    expect((await chats())[0]).toMatchObject({ unread: 0 });
    expect((await chats(await as(instructor)))[0]).toMatchObject({
      canPost: true,
      isAdmin: true,
    });
  });

  it("names the other one of two, and the mentor of a mentor's group", async () => {
    const { mentor, classmate, student: me } = room;
    const pair = await createChat({ type: "DIRECT" }, me, classmate);
    const group = await createChat(
      { type: "MENTOR", mentorUsername: mentor.username },
      ...[me, classmate, mentor],
    );
    const list = await chats();
    const find = (id: string) => list.find((chat) => chat.id === id);
    expect(find(pair.id)).toMatchObject({
      person: { id: classmate.id, name: classmate.name, role: "STUDENT" },
      faces: [{ id: classmate.id }],
    });
    expect(find(group.id)).toMatchObject({
      person: { id: mentor.id, role: "MENTOR" },
      faces: [{ id: mentor.id }, { id: me.id }],
    });
  });

  it("leaves out archived chats and those of others", async () => {
    await createChat({ archivedAt: new Date() }, room.student);
    await createChat({}, room.classmate, room.mentor);
    expect(await chats()).toEqual([]);
  });

  it("offers a student the mentor, until they have a chat", async () => {
    const mentors = async (user: TestUser) =>
      (await (await as(user)).chat.list()).mentors.map(({ id }) => id);
    expect(await mentors(room.student)).toEqual([room.mentor.id]);
    expect(await mentors(room.mentor)).toEqual([]);
    await student.chat.createOrGetDM({ targetUserId: room.mentor.id });
    expect(await mentors(room.student)).toEqual([]);
  });
});

describe("searching a chat", () => {
  it("finds words in any case, but nothing deleted, and only for members", async () => {
    const { student: me, instructor } = room;
    const { id: groupId } = await createChat({}, instructor, me);
    await write(groupId, me, "The Event Loop", 1);
    await write(groupId, instructor, "event listeners", 2);
    await write(groupId, me, "event, deleted", 3, { deletedAt: new Date() });
    const found = await student.chat.search({ groupId, query: "event" });
    expect(found.map(({ content }) => content)).toEqual([
      "event listeners",
      "The Event Loop",
    ]);
    await expectDenied(
      (await as(room.classmate)).chat.search({ groupId, query: "event" }),
    );
  });
});
