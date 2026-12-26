import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Prisma } from "@tutly/db";
import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import {
  createAssignment,
  createClass,
  createClassroom,
  createSubmission,
} from "./harness/factories";
import { as } from "./harness/session";

/** Noon in India, so many days ago. */
const noon = (daysAgo: number, minutes = 0) => {
  const day = new Date(Date.now() - daysAgo * 24 * 60 * 60_000);
  const at = new Date(`${day.toISOString().slice(0, 10)}T12:00:00+05:30`);
  return new Date(at.getTime() + minutes * 60_000);
};

let room: Classroom;
let student: Api;

beforeEach(async () => {
  room = await createClassroom();
  student = await as(room.student);
});

const tell = (
  eventType: Prisma.NotificationUncheckedCreateInput["eventType"],
  causedObjects: Prisma.InputJsonValue,
  createdAt: Date,
  rest: Partial<Prisma.NotificationUncheckedCreateInput> = {},
) =>
  db.notification.create({
    data: {
      intendedForId: room.student.id,
      causedById: room.mentor.id,
      mediumSent: "NOTIFICATION",
      eventType,
      causedObjects,
      createdAt,
      message: "Stored text",
      ...rest,
    },
  });
const about = (...objectIds: string[]) => ({
  courseId: room.course.id,
  objectIds,
});
const feed = async (input: { unreadOnly?: boolean } = {}) =>
  (await student.notifications.feed(input)).items;

describe("the rows", () => {
  it("put together what belongs together on one day", async () => {
    const second = await createClass(room.course);
    await tell("CLASS_CREATED", about(room.cls.id), noon(1));
    await tell("CLASS_CREATED", about(second.id), noon(1, 30));
    await tell("CLASS_CREATED", about(second.id), noon(2));
    await tell("ASSIGNMENT_CREATED", about(room.assignment.id), noon(1, 10));

    const items = await feed();
    expect(items.map(({ content, count }) => [content.kind, count])).toEqual([
      ["class", 2],
      ["assignment", 1],
      ["class", 1],
    ]);
    expect(items[0]).toMatchObject({
      at: noon(1, 30),
      unread: true,
      course: { id: room.course.id, title: room.course.title },
    });
    expect(items[0]?.ids).toHaveLength(2);
  });

  it("know the class, the assignment and the mark", async () => {
    await db.class.update({
      where: { id: room.cls.id },
      data: { title: "session-7" },
    });
    const work = await createAssignment(room.cls);
    const submission = await createSubmission(room.enrollment, work);
    await db.point.create({
      data: {
        submissionId: submission.id,
        category: "OTHER",
        score: 8,
        feedback: "Clean work",
      },
    });
    await tell("CLASS_CREATED", about(room.cls.id), noon(1));
    await tell("ASSIGNMENT_CREATED", about(room.assignment.id), noon(2));
    await tell("ASSIGNMENT_REVIEWED", about(submission.id), noon(3));

    const items = await feed();
    expect(items.map(({ content }) => content)).toMatchObject([
      {
        kind: "class",
        classes: [{ id: room.cls.id, title: "session-7", number: 7 }],
      },
      {
        kind: "assignment",
        work: [{ id: room.assignment.id, status: { kind: "todo" } }],
      },
      {
        kind: "marked",
        work: [{ id: work.id, score: 8, maxScore: 10, feedback: "Clean work" }],
      },
    ]);
    expect(items[2]?.person).toMatchObject({ name: room.mentor.name });
  });

  it("fall back to their text when the thing is gone or out of reach", async () => {
    await tell("CLASS_CREATED", about("deleted"), noon(1));
    await tell("CLASS_CREATED", about(room.cls.id), noon(2));
    await db.enrolledUsers.delete({ where: { id: room.enrollment.id } });
    expect((await feed()).map(({ content }) => content)).toEqual([
      { kind: "text", text: "Stored text", url: null },
      { kind: "text", text: "Stored text", url: null },
    ]);
  });

  it("belong to one person", async () => {
    await tell("CLASS_CREATED", about(room.cls.id), noon(1));
    for (const other of [room.classmate, room.mentor, room.outsider]) {
      const api = await as(other);
      expect((await api.notifications.feed({})).items).toEqual([]);
    }
  });

  it("come page by page, each once", async () => {
    for (let day = 1; day <= 7; day++) {
      await tell("CLASS_CREATED", about(room.cls.id), noon(day));
      await tell("ASSIGNMENT_CREATED", about(room.assignment.id), noon(day));
    }
    const seen: string[] = [];
    let cursor: { at: Date; id: string } | null = null;
    do {
      const page: Awaited<ReturnType<Api["notifications"]["feed"]>> =
        await student.notifications.feed({ limit: 4, cursor });
      seen.push(...page.items.flatMap((item) => item.ids));
      cursor = page.next;
    } while (cursor);
    expect(seen).toHaveLength(14);
    expect(new Set(seen).size).toBe(14);
  });
});

describe("messages", () => {
  const write = async (from: TestUser, ...texts: string[]) => {
    const { groupId } = await (
      await as(from)
    ).chat.createOrGetDM({ targetUserId: room.student.id });
    for (const content of texts) {
      await (await as(from)).chat.sendMessage({ groupId, content });
    }
    await vi.waitFor(
      async () =>
        expect(
          await db.notification.count({
            where: { intendedForId: room.student.id, causedById: from.id },
          }),
        ).toBe(texts.length),
      { timeout: 10_000 },
    );
    return groupId;
  };

  it("of one conversation are one row with the last words", async () => {
    const groupId = await write(room.mentor, "Hello", "Are you coming?");
    const items = await feed();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      count: 2,
      person: { id: room.mentor.id },
      content: {
        kind: "message",
        groupId,
        isDirect: true,
        quote: "Are you coming?",
        canReply: true,
      },
    });
  });

  it("are read once the conversation is", async () => {
    const groupId = await write(room.mentor, "Hello");
    await write(room.classmate, "Me too");
    expect(await student.notifications.unread()).toEqual({ count: 2 });

    await student.chat.markRead({ groupId });
    expect(await student.notifications.unread()).toEqual({ count: 1 });
    expect((await feed({ unreadOnly: true }))[0]?.person?.id).toBe(
      room.classmate.id,
    );
  });
});

describe("what was seen", () => {
  it("counts rows and not single notifications", async () => {
    const [a, b] = await Promise.all([
      tell("CLASS_CREATED", about(room.cls.id), noon(1)),
      tell("CLASS_CREATED", about(room.cls.id), noon(1, 5)),
    ]);
    await tell("ASSIGNMENT_CREATED", about(room.assignment.id), noon(1));
    expect(await student.notifications.unread()).toEqual({ count: 2 });

    await student.notifications.markSeen({ ids: [a.id, b.id] });
    expect(await student.notifications.unread()).toEqual({ count: 1 });
    expect(await feed({ unreadOnly: true })).toHaveLength(1);
    expect((await feed()).map(({ unread }) => unread)).toEqual([false, true]);
  });

  it("cannot be decided for somebody else", async () => {
    const { id } = await tell("CLASS_CREATED", about(room.cls.id), noon(1));
    await (await as(room.classmate)).notifications.markSeen({ ids: [id] });
    expect(await student.notifications.unread()).toEqual({ count: 1 });
  });
});
