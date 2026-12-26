import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import {
  createClassroom,
  createOrganization,
  createUser,
} from "./harness/factories";
import { as } from "./harness/session";

let room: Classroom;
let mentor: Api;
let student: Api;
let outsider: Api;

beforeEach(async () => {
  room = await createClassroom();
  [mentor, student, outsider] = await Promise.all([
    as(room.mentor),
    as(room.student),
    as(room.outsider),
  ]);
});

const createGroup = (...members: TestUser[]) =>
  mentor.chat.createGroup({
    name: "Study group",
    memberUserIds: members.map(({ id }) => id),
  });

const memberIds = async (groupId: string) =>
  (await db.groupMember.findMany({ where: { groupId } }))
    .map(({ userId }) => userId)
    .sort();

const texts = async (api: Api, groupId: string) =>
  (await api.chat.getMessages({ groupId })).messages
    .filter(({ type, deletedAt }) => type === "TEXT" && !deletedAt)
    .map(({ content }) => content);

const notificationsFor = (user: TestUser) =>
  db.notification.findMany({ where: { intendedForId: user.id } });

describe("group chat", () => {
  it("is created with its members and delivers messages in order", async () => {
    const group = await createGroup(room.student);
    expect(await memberIds(group.id)).toEqual(
      [room.mentor.id, room.student.id].sort(),
    );

    await mentor.chat.sendMessage({ groupId: group.id, content: "Hello" });
    await student.chat.sendMessage({ groupId: group.id, content: "Hi" });
    expect(await texts(student, group.id)).toEqual(["Hello", "Hi"]);
  });

  it("is closed to people who are not members", async () => {
    const group = await createGroup(room.student);
    await expectDenied(outsider.chat.getMessages({ groupId: group.id }));
    await expectDenied(
      outsider.chat.sendMessage({ groupId: group.id, content: "Let me in" }),
    );
    expect(
      await db.message.count({ where: { senderId: room.outsider.id } }),
    ).toBe(0);
  });

  it("only takes members of the same organisation", async () => {
    const elsewhere = await createUser(await createOrganization());
    await expectDenied(createGroup(room.student, elsewhere));

    const group = await createGroup(room.student);
    await expectDenied(
      mentor.chat.addMembers({ groupId: group.id, userIds: [elsewhere.id] }),
    );
    expect(await memberIds(group.id)).not.toContain(elsewhere.id);
  });

  it("lets its admin add and remove members, and members leave", async () => {
    const group = await createGroup(room.student);
    await expectDenied(
      student.chat.addMembers({
        groupId: group.id,
        userIds: [room.outsider.id],
      }),
    );

    await mentor.chat.addMembers({
      groupId: group.id,
      userIds: [room.outsider.id, room.classmate.id],
    });
    expect(await memberIds(group.id)).toHaveLength(4);

    await mentor.chat.removeMember({
      groupId: group.id,
      targetUserId: room.outsider.id,
    });
    await student.chat.leaveGroup({ groupId: group.id });
    expect(await memberIds(group.id)).toEqual(
      [room.mentor.id, room.classmate.id].sort(),
    );
    await expectDenied(student.chat.getMessages({ groupId: group.id }));
  });

  it("can be limited to posts by admins", async () => {
    const group = await createGroup(room.student);
    await mentor.chat.updatePostingPolicy({
      groupId: group.id,
      postingPolicy: "ADMINS_ONLY",
    });
    await expectDenied(
      student.chat.sendMessage({ groupId: group.id, content: "Question" }),
    );
    await mentor.chat.sendMessage({ groupId: group.id, content: "Notice" });
    expect(await texts(student, group.id)).toEqual(["Notice"]);
  });

  it("tracks unread messages until they are read", async () => {
    const group = await createGroup(room.student);
    await student.chat.markRead({ groupId: group.id });
    await mentor.chat.sendMessage({ groupId: group.id, content: "One" });
    await mentor.chat.sendMessage({ groupId: group.id, content: "Two" });

    const unread = async (api: Api) =>
      (await api.chat.getMyGroups()).find(({ id }) => id === group.id)
        ?.unreadCount;
    expect(await unread(student)).toBe(2);
    expect((await student.chat.getUnreadCount()).count).toBe(1);

    await student.chat.markRead({ groupId: group.id });
    expect(await unread(student)).toBe(0);
    expect((await student.chat.getUnreadCount()).count).toBe(0);
  });

  it("lets the sender or an admin delete a message, but no one else", async () => {
    const group = await createGroup(room.student, room.classmate);
    const send = (content: string) =>
      student.chat.sendMessage({ groupId: group.id, content });
    const [first, second] = [await send("First"), await send("Second")];

    await expectDenied(
      (await as(room.classmate)).chat.deleteMessage({ messageId: first.id }),
    );
    await student.chat.deleteMessage({ messageId: first.id });
    await mentor.chat.deleteMessage({ messageId: second.id });
    expect(await texts(student, group.id)).toEqual([]);
  });

  it("does not send what a deleted message said, nor in an answer to it", async () => {
    const { id: groupId } = await createGroup(room.student);
    const secret = await student.chat.sendMessage({
      groupId,
      content: "My password",
      metadata: { fileName: "password.txt" },
    });
    const answer = await mentor.chat.sendMessage({
      groupId,
      content: "Delete that",
      replyToId: secret.id,
    });
    await student.chat.deleteMessage({ messageId: secret.id });

    const { messages } = await mentor.chat.getMessages({ groupId });
    const polled = await mentor.chat.getNewMessages({
      groupId,
      since: new Date(0),
    });
    for (const list of [messages, polled]) {
      expect(list.find(({ id }) => id === secret.id)).toMatchObject({
        content: "",
        metadata: null,
        deletedAt: expect.any(Date) as Date,
      });
      expect(list.find(({ id }) => id === answer.id)).toMatchObject({
        content: "Delete that",
        replyTo: { content: "Deleted message" },
      });
      expect(JSON.stringify(list)).not.toMatch(/password/i);
    }
  });

  it("notifies a member who is mentioned", async () => {
    const group = await createGroup(room.student, room.classmate);
    await mentor.chat.sendMessage({
      groupId: group.id,
      content: `Well done @${room.student.username} and @${room.outsider.username}`,
    });
    await vi.waitFor(async () =>
      expect(await notificationsFor(room.student)).toMatchObject([
        { eventType: "CHAT_MENTION", causedById: room.mentor.id, readAt: null },
      ]),
    );
    expect(await notificationsFor(room.classmate)).toEqual([]);
    expect(await notificationsFor(room.outsider)).toEqual([]);
  });
});

describe("direct messages", () => {
  it("reuse one conversation, whoever opens it", async () => {
    const opened = await mentor.chat.createOrGetDM({
      targetUserId: room.student.id,
    });
    const reopened = await student.chat.createOrGetDM({
      targetUserId: room.mentor.id,
    });
    expect(reopened.groupId).toBe(opened.groupId);
    expect(await memberIds(opened.groupId)).toEqual(
      [room.mentor.id, room.student.id].sort(),
    );
  });

  it("notify the other person only", async () => {
    const { groupId } = await mentor.chat.createOrGetDM({
      targetUserId: room.student.id,
    });
    await mentor.chat.sendMessage({ groupId, content: "Can we talk?" });

    await vi.waitFor(async () =>
      expect(await notificationsFor(room.student)).toMatchObject([
        { eventType: "DIRECT_MESSAGE", causedById: room.mentor.id },
      ]),
    );
    expect(await notificationsFor(room.mentor)).toEqual([]);
  });

  it("stay private to the two people", async () => {
    const { groupId } = await mentor.chat.createOrGetDM({
      targetUserId: room.student.id,
    });
    await expectDenied(
      (await as(room.instructor)).chat.getMessages({ groupId }),
    );
  });

  it("cannot be opened with someone from another organisation", async () => {
    const elsewhere = await createUser(await createOrganization());
    await expectDenied(
      mentor.chat.createOrGetDM({ targetUserId: elsewhere.id }),
    );
    expect(
      await db.groupMember.count({ where: { userId: elsewhere.id } }),
    ).toBe(0);
  });
});

describe("course chat", () => {
  it("announces new classes and assignments", async () => {
    const instructor = await as(room.instructor);
    const group = await db.chatGroup.create({
      data: {
        name: "Course chat",
        type: "COURSE",
        courseId: room.course.id,
        createdById: room.instructor.id,
      },
    });
    const cls = await instructor.classes.createClass({
      courseId: room.course.id,
      classTitle: "Loops",
      videoLink: null,
      videoType: "YOUTUBE",
    });
    await instructor.attachments.createAttachment({
      title: "Practise loops",
      attachmentType: "ASSIGNMENT",
      submissionMode: "EXTERNAL_LINK",
      courseId: room.course.id,
      classId: cls.id,
    });

    const activity = await db.message.findMany({
      where: { groupId: group.id, type: "ACTIVITY" },
      orderBy: { createdAt: "asc" },
    });
    expect(activity).toHaveLength(2);
    expect(activity[0]?.content).toContain("Loops");
    expect(activity[1]?.content).toContain("Practise loops");
  });
});

describe("notifications", () => {
  const notify = (user: TestUser, message: string) =>
    db.notification.create({
      data: { intendedForId: user.id, eventType: "CUSTOM_MESSAGE", message },
    });

  it("are listed only for the person they are for", async () => {
    await notify(room.student, "For the student");
    await notify(room.classmate, "For the classmate");
    const listed = await student.notifications.getNotifications();
    expect(listed.map(({ message }) => message)).toEqual(["For the student"]);
  });

  it("switch between read and unread", async () => {
    const { id } = await notify(room.student, "Hello");
    const readAt = async () =>
      (await db.notification.findUniqueOrThrow({ where: { id } })).readAt;

    await student.notifications.toggleNotificationAsReadStatus({ id });
    expect(await readAt()).toBeInstanceOf(Date);
    await student.notifications.toggleNotificationAsReadStatus({ id });
    expect(await readAt()).toBeNull();
  });

  it("cannot be changed by anyone else", async () => {
    const { id } = await notify(room.student, "Hello");
    await expectDenied(
      outsider.notifications.toggleNotificationAsReadStatus({ id }),
    );
    await outsider.notifications.markAllNotificationsAsRead();
    expect(await notificationsFor(room.student)).toMatchObject([
      { readAt: null },
    ]);
  });

  it("can all be marked as read", async () => {
    await notify(room.student, "One");
    await notify(room.student, "Two");
    await student.notifications.markAllNotificationsAsRead();
    const unread = (await notificationsFor(room.student)).filter(
      ({ readAt }) => !readAt,
    );
    expect(unread).toEqual([]);
  });
});
