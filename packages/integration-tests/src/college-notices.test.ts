import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { getPushSenders } from "@tutly/api/lib/push";
import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied, expectError } from "./harness/expect";
import {
  createClassroom,
  createCourse,
  createUser,
  enroll,
} from "./harness/factories";
import { as } from "./harness/session";

let owner: Api;
let room: Classroom;
let admin: TestUser;
let office: Api;

beforeAll(async () => {
  owner = await as(await createUser(null, { role: "SUPER_ADMIN" }));
});

beforeEach(async () => {
  room = await createClassroom();
  admin = await createUser(room.organization, { role: "ADMIN" });
  office = await as(admin);
});

type Readers = Parameters<Api["collegeNotices"]["count"]>[0];
const NOBODY = { courseIds: [], roles: [] };
const everybody: Readers = { roles: ["STUDENT", "MENTOR", "INSTRUCTOR"] };

const send = async (
  title: string,
  readers: Readers = everybody,
  { by = office, ...rest }: { by?: Api; onPhone?: boolean } = {},
) =>
  (await by.collegeNotices.send({ title, text: `${title}.`, readers, ...rest }))
    .id;
const noticesOf = async (user: TestUser) =>
  (await (await as(user)).collegeNotices.list({})).items;
const titles = async (user: TestUser) =>
  (await noticesOf(user)).map(({ title }) => title);
const inBell = async (user: TestUser) =>
  (await (await as(user)).notifications.feed({})).items.map(
    ({ content }) => content.kind === "notice" && content.title,
  );
/** People are told after the action has returned. */
const told = (user: TestUser, ...expected: string[]) =>
  vi.waitFor(async () => expect(await inBell(user)).toEqual(expected), {
    timeout: 10_000,
  });

describe("who reads a notice", () => {
  it("reaches a course with its students and mentors, and nobody else", async () => {
    await send("Ward visit", { courseIds: [room.course.id] });
    for (const reader of [room.student, room.classmate, room.mentor]) {
      expect(await titles(reader)).toEqual(["Ward visit"]);
      await told(reader, "Ward visit");
    }
    expect(await titles(room.outsider)).toEqual([]);
    expect(await inBell(room.outsider)).toEqual([]);
    expect((await (await as(room.outsider)).chat.list()).notices).toBeNull();
  });

  it("reaches a role in the whole college, but no other college", async () => {
    const elsewhere = await createClassroom();
    await send("Fees", { roles: ["STUDENT"] });
    expect(await titles(room.outsider)).toEqual(["Fees"]);
    expect(await titles(room.mentor)).toEqual([]);
    expect(await titles(elsewhere.student)).toEqual([]);
    expect(await titles(elsewhere.instructor)).toEqual([]);
  });

  it("leaves out a course that somebody had finished before", async () => {
    await db.enrolledUsers.update({
      where: { id: room.enrollment.id },
      data: { endDate: new Date(Date.now() - 60_000) },
    });
    await send("Exam hall", { courseIds: [room.course.id] });
    expect(await titles(room.student)).toEqual([]);
    expect(await titles(room.classmate)).toEqual(["Exam hall"]);
  });

  it("counts the people before it is sent, without the one who writes", async () => {
    const other = await createCourse(room.instructor);
    await enroll(room.outsider, other, room.mentor);
    const teacher = await as(room.instructor);
    const count = async (readers: Readers) =>
      Object.fromEntries(
        (await teacher.collegeNotices.count(readers)).map((row) => [
          row.role,
          row.count,
        ]),
      );
    expect(await count({ courseIds: [other.id] })).toEqual({
      STUDENT: 1,
      MENTOR: 1,
    });
    // Whoever is in both courses is one person.
    expect(await count({ courseIds: [room.course.id, other.id] })).toEqual({
      STUDENT: 3,
      MENTOR: 2,
    });
    expect(await count(NOBODY)).toEqual({});
    await expectError(send("Alone", NOBODY), "BAD_REQUEST");
  });
});

describe("what is new", () => {
  it("counts until the notices are opened, and says who has not yet", async () => {
    const first = await send("First");
    const student = await as(room.student);
    await told(room.student, "First");
    expect((await student.chat.list()).notices).toMatchObject({
      ...{ canWrite: false, unread: 1 },
      last: { title: "First" },
    });
    expect(await student.chat.getUnreadCount()).toEqual({ count: 1 });

    await student.collegeNotices.markRead();
    expect((await student.chat.list()).notices?.unread).toBe(0);
    expect(await student.chat.getUnreadCount()).toEqual({ count: 0 });
    expect(await student.notifications.unread()).toMatchObject({ count: 0 });

    const [notice] = (await office.collegeNotices.list({})).items;
    expect(notice).toMatchObject({ id: first, readBy: 1, canChange: true });
    const { all, missing, items } = await office.collegeNotices.notYet({
      id: first,
    });
    expect([all, missing]).toEqual([6, 5]);
    expect(items.map(({ id }) => id)).not.toContain(room.student.id);

    // A new one is unread again for everybody.
    await send("Second");
    expect((await student.chat.list()).notices?.unread).toBe(1);
    const again = (await office.collegeNotices.list({})).items;
    expect(again.map(({ title, readBy }) => [title, readBy])).toEqual([
      ["Second", 0],
      ["First", 1],
    ]);
  });

  it("does not greet a new student with a pile of old ones", async () => {
    await send("Old");
    const late = await createUser(room.organization);
    expect((await (await as(late)).chat.list()).notices).toMatchObject({
      ...{ unread: 0, last: { title: "Old" } },
    });
  });

  it("goes page by page through the list of who is missing", async () => {
    const id = await send("Fees");
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page: Awaited<ReturnType<Api["collegeNotices"]["notYet"]>> =
        await office.collegeNotices.notYet({ id, cursor, limit: 2 });
      seen.push(...page.items.map((person) => person.id));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toHaveLength(6);
    expect(new Set(seen).size).toBe(6);
  });
});

describe("students", () => {
  it("never learn who has read a notice, and cannot write one", async () => {
    const id = await send("Fees");
    const [notice] = await noticesOf(room.student);
    expect(notice).toMatchObject({ readBy: null, canChange: false });
    for (const user of [room.student, room.mentor]) {
      const api = await as(user);
      await expectDenied(api.collegeNotices.notYet({ id }));
      await expectDenied(send("Party", everybody, { by: api }));
      await expectDenied(api.collegeNotices.delete({ id }));
      await expectDenied(
        api.collegeNotices.change({ id, title: "No fees", text: "None." }),
      );
    }
  });

  it("find no way to the notices of others through the chat", async () => {
    const id = await send("Only for mentors", { roles: ["MENTOR"] });
    const student = await as(room.student);
    await student.collegeNotices.markRead();
    const { groupId } = await db.message.findUniqueOrThrow({ where: { id } });
    const group = { groupId };
    for (const call of [
      () => student.chat.getMessages(group),
      () => student.chat.getNewMessages({ ...group, since: new Date(0) }),
      () => student.chat.search({ ...group, query: "mentors" }),
      () => student.chat.getMembers(group),
      () => student.chat.getGroupInfo(group),
      () => student.chat.getPinnedMessages(group),
      () => student.chat.sendMessage({ ...group, content: "Me too" }),
      () => student.chat.toggleReaction({ messageId: id, emoji: "👍" }),
    ]) {
      await expectDenied(call());
    }
    const { chats } = await student.chat.list();
    expect(chats.map((chat) => chat.id)).not.toContain(groupId);
    expect(
      (await student.chat.getMyGroups()).map((mine) => mine.id),
    ).not.toContain(groupId);
  });

  it("know whom to ask", async () => {
    await send("Fees");
    const { office: whom, people } = await (
      await as(room.student)
    ).collegeNotices.list({});
    expect(whom).toEqual({ id: admin.id });
    expect(people).toBe(7);
  });
});

describe("afterwards", () => {
  it("can be changed, and the bell says the new words", async () => {
    const id = await send("Exam on Monday");
    await told(room.student, "Exam on Monday");
    await office.collegeNotices.change({
      ...{ id, title: "Exam on Tuesday", text: "The hall is taken." },
    });
    expect(await noticesOf(room.student)).toMatchObject([
      {
        ...{ title: "Exam on Tuesday", text: "The hall is taken." },
        ...{ isChanged: true, writer: null },
      },
    ]);
    await told(room.student, "Exam on Tuesday");
  });

  it("is gone everywhere once it is deleted", async () => {
    const id = await send("Mistake");
    await told(room.student, "Mistake");
    await office.collegeNotices.delete({ id });
    expect(await titles(room.student)).toEqual([]);
    expect(await inBell(room.student)).toEqual([]);
    await expectDenied(office.collegeNotices.notYet({ id }));
  });

  it("belongs to who wrote it, and to the office", async () => {
    const teacher = await as(room.instructor);
    const theirs = await send("Lab", { roles: ["STUDENT"] }, { by: teacher });
    const ours = await send("Fees");
    await expectDenied(teacher.collegeNotices.delete({ id: ours }));
    expect(await noticesOf(room.student)).toMatchObject([
      { title: "Fees", writer: null },
      { title: "Lab", writer: room.instructor.name },
    ]);
    await office.collegeNotices.delete({ id: theirs });

    const other = await createClassroom();
    const stranger = await createUser(other.organization, { role: "ADMIN" });
    await expectDenied(
      (await as(stranger)).collegeNotices.delete({ id: ours }),
    );
    await expectDenied(
      send("Hi", { courseIds: [room.course.id] }, { by: await as(stranger) }),
    );
  });

  it("is sent once, however often the button was pressed", async () => {
    const notice = {
      ...{ title: "Fees", text: "Pay.", readers: everybody },
      idempotencyKey: "one-press-of-the-button",
    };
    const [one, two] = await Promise.all([
      office.collegeNotices.send(notice),
      office.collegeNotices.send(notice),
    ]);
    expect(one).toEqual(two);
    expect(await titles(room.student)).toEqual(["Fees"]);
    await told(room.student, "Fees");
  });

  it("only carries files that who writes has uploaded", async () => {
    const file = await db.file.create({
      data: {
        ...{ name: "fees.pdf", internalName: "x", isUploaded: true },
        ...{ uploadedById: admin.id, publicUrl: "https://files.test/fees.pdf" },
      },
    });
    const words = { title: "Fees", text: "Pay.", readers: everybody };
    const { id } = await office.collegeNotices.send({
      ...words,
      fileId: file.id,
    });
    const shown = { name: "fees.pdf", url: "https://files.test/fees.pdf" };
    expect(await noticesOf(room.student)).toMatchObject([{ file: shown }]);
    const teacher = await as(room.instructor);
    await expectDenied(
      teacher.collegeNotices.send({ ...words, fileId: file.id }),
    );

    const next = { id, title: "Fees", text: "Pay soon." };
    await office.collegeNotices.change(next);
    expect(await noticesOf(room.student)).toMatchObject([{ file: shown }]);
    await office.collegeNotices.change({ ...next, fileId: null });
    expect(await noticesOf(room.student)).toMatchObject([{ file: null }]);
  });
});

describe("the phone", () => {
  const senders = getPushSenders();
  const { ANDROID } = senders;
  const allow = async (isOn: boolean) => {
    await owner.notificationSettings.setAudience({
      everyone: isOn,
      testUsernames: [],
    });
    await owner.notificationSettings.setSending({
      event: "COLLEGE_NOTICE",
      enabled: isOn,
    });
  };

  // Files in one worker share a database.
  afterAll(async () => {
    senders.ANDROID = ANDROID;
    await allow(false);
  });

  it("rings only when the owner allows it and the writer asks for it", async () => {
    const rung: string[] = [];
    senders.ANDROID = (targets) => {
      rung.push(...targets.map(({ message }) => message.body));
      return Promise.resolve(targets.map(() => "sent" as const));
    };
    const { id } = room.student;
    await db.deviceToken.create({
      data: { userId: id, token: id, platform: "ANDROID" },
    });
    // The test must also pass at night.
    await db.user.update({ where: { id }, data: { quietHoursOff: true } });

    expect((await office.collegeNotices.options()).canRing).toBe(false);
    await send("Before", everybody, { onPhone: true });
    await told(room.student, "Before");

    await allow(true);
    expect((await office.collegeNotices.options()).canRing).toBe(true);
    await send("Quiet");
    await told(room.student, "Quiet", "Before");
    await send("Loud", everybody, { onPhone: true });
    await vi.waitFor(() => expect(rung).toEqual(["Loud"]), { timeout: 10_000 });
  });
});
