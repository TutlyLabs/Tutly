import { beforeEach, describe, expect, it } from "vitest";

import { forgetReportedMessages } from "@tutly/api/jobs/forget-reported-messages";
import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied, expectError } from "./harness/expect";
import { createClassroom, createUser } from "./harness/factories";
import { as } from "./harness/session";

let room: Classroom;
let admin: TestUser;
let office: Api;
let reporter: Api;
let group: string;

const createChat = async (
  type: "CUSTOM" | "DIRECT",
  ...members: TestUser[]
) => {
  const { id } = await db.chatGroup.create({
    data: {
      type,
      name: type === "DIRECT" ? "DM" : "Moot court",
      createdById: members[0]!.id,
      members: { create: members.map(({ id: userId }) => ({ userId })) },
    },
  });
  return id;
};
let minute = 0;
const write = async (groupId: string, by: TestUser, content: string) =>
  (
    await db.message.create({
      data: {
        groupId,
        content,
        senderId: by.id,
        createdAt: new Date(Date.now() - 3_600_000 + ++minute * 1_000),
      },
    })
  ).id;

beforeEach(async () => {
  room = await createClassroom();
  admin = await createUser(room.organization, { role: "ADMIN" });
  office = await as(admin);
  reporter = await as(room.student);
  group = await createChat(
    "CUSTOM",
    room.classmate,
    room.student,
    room.outsider,
  );
});

const inBell = async (user: TestUser) =>
  (await (await as(user)).notifications.feed({})).items.map(({ content }) =>
    content.kind === "text" ? content.text.split(": ")[0] : content.kind,
  );
const open = async (api = office) => (await api.messageReports.list({})).items;
const done = async (api = office) =>
  (await api.messageReports.list({ isDone: true })).items;

describe("a report", () => {
  it("shows the message with one before and one after, and who reported it", async () => {
    await write(group, room.outsider, "Long ago");
    await write(group, room.outsider, "Who compares answers?");
    const bad = await write(group, room.classmate, "Ask the one who copies");
    await write(group, room.outsider, "That is not fair");
    await write(group, room.outsider, "Later");
    expect(await reporter.messageReports.judges({ messageId: bad })).toEqual({
      isCollege: true,
      name: admin.name,
      others: 0,
    });
    await reporter.messageReports.report({
      messageId: bad,
      reason: "Not true",
    });

    expect(await open()).toMatchObject([
      {
        id: bad,
        before: { content: "Who compares answers?" },
        message: {
          content: "Ask the one who copies",
          sender: { id: room.classmate.id },
        },
        after: { content: "That is not fair" },
        where: { isDirect: false, name: "Moot court", people: 3 },
        reports: [{ reason: "Not true", reporter: { id: room.student.id } }],
        isGone: false,
      },
    ]);
    expect(await inBell(admin)).toEqual(["Somebody reported a message"]);
    expect((await office.chat.list()).openReports).toBe(1);
  });

  it("shows nothing else from a conversation between two", async () => {
    const pair = await createChat("DIRECT", room.classmate, room.student);
    await write(pair, room.student, "Something private");
    const bad = await write(pair, room.classmate, "Send me your answers, or");
    await write(pair, room.student, "Please stop");
    await reporter.messageReports.report({ messageId: bad });
    const [report] = await open();
    expect(report).toMatchObject({
      before: null,
      after: null,
      where: { isDirect: true },
    });
    expect(JSON.stringify(report)).not.toMatch(/private|stop/);
  });

  it("is one, however many people report the same message", async () => {
    const bad = await write(group, room.classmate, "Bad words");
    const other = await as(room.outsider);
    await reporter.messageReports.report({ messageId: bad });
    await other.messageReports.report({ messageId: bad });
    expect(await reporter.messageReports.report({ messageId: bad })).toEqual({
      isNew: false,
    });
    const [report, ...more] = await open();
    expect(more).toEqual([]);
    expect(report?.reports).toHaveLength(2);
    expect(await inBell(admin)).toHaveLength(1);
  });

  it("is only for what somebody else wrote where one can read it", async () => {
    const own = await write(group, room.student, "Mine");
    await expectDenied(reporter.messageReports.report({ messageId: own }));
    const elsewhere = await createChat("CUSTOM", room.classmate, room.outsider);
    const unseen = await write(elsewhere, room.classmate, "Elsewhere");
    await expectDenied(reporter.messageReports.report({ messageId: unseen }));
    await expectDenied(reporter.messageReports.judges({ messageId: unseen }));
  });
});

describe("who decides", () => {
  it("is the college of the one who reported, and nobody else", async () => {
    const bad = await write(group, room.classmate, "Bad words");
    await reporter.messageReports.report({ messageId: bad });
    const stranger = await createUser((await createClassroom()).organization, {
      role: "ADMIN",
    });
    const boss = await createUser(null, { role: "SUPER_ADMIN" });
    for (const user of [stranger, boss, room.instructor]) {
      const api = await as(user);
      expect(await open(api)).toEqual([]);
      expect((await api.chat.list()).openReports).toBe(0);
      await expectDenied(
        api.messageReports.decide({ messageId: bad, decision: "KEPT" }),
      );
    }
    for (const user of [room.student, room.classmate, room.mentor]) {
      const api = await as(user);
      await expectDenied(api.messageReports.list({}));
      await expectDenied(
        api.messageReports.decide({ messageId: bad, decision: "DELETED" }),
      );
    }
  });

  it("is never the one it is about", async () => {
    const chat = await createChat("CUSTOM", admin, room.student);
    const bad = await write(chat, admin, "From the office");
    const boss = await createUser(null, { role: "SUPER_ADMIN" });
    const judges = await reporter.messageReports.judges({ messageId: bad });
    expect(judges.isCollege).toBe(false);
    await reporter.messageReports.report({ messageId: bad });
    expect(await open()).toEqual([]);
    await expectDenied(
      office.messageReports.decide({ messageId: bad, decision: "KEPT" }),
    );
    const ids = (await open(await as(boss))).map(({ id }) => id);
    expect(ids).toContain(bad);

    // With a second admin it stays inside the college.
    const second = await createUser(room.organization, { role: "ADMIN" });
    expect((await open(await as(second))).map(({ id }) => id)).toEqual([bad]);
    const others = (await open(await as(boss))).map(({ id }) => id);
    expect(others).not.toContain(bad);
  });
});

describe("the decision", () => {
  const seenBy = async (user: TestUser, messageId: string) =>
    (await (await as(user)).chat.getMessages({ groupId: group })).messages.find(
      ({ id }) => id === messageId,
    );

  it("deletes the message for everybody, and tells only the writer by whom", async () => {
    const bad = await write(group, room.classmate, "Bad words");
    await reporter.messageReports.report({ messageId: bad });
    await office.messageReports.decide({
      messageId: bad,
      decision: "DELETED",
    });

    expect(await seenBy(room.classmate, bad)).toMatchObject({
      content: "",
      metadata: null,
      byCollege: true,
    });
    const forOthers = await seenBy(room.outsider, bad);
    expect(forOthers).toMatchObject({ content: "", byCollege: false });
    expect(JSON.stringify(forOthers)).not.toMatch(/Bad words|college.*true/i);

    expect(await inBell(room.student)).toEqual([
      "The message you reported was deleted",
    ]);
    // The writer never learns that there was a report.
    expect(await inBell(room.classmate)).toEqual([]);
    expect(await open()).toEqual([]);
    expect(await done()).toMatchObject([
      {
        id: bad,
        decision: "DELETED",
        decidedBy: admin.name,
        message: { content: "Bad words" },
      },
    ]);
    await expectError(
      office.messageReports.decide({ messageId: bad, decision: "KEPT" }),
      "CONFLICT",
    );
  });

  it("is quiet in the bell of every admin once it is decided", async () => {
    const second = await createUser(room.organization, { role: "ADMIN" });
    const [bad, other] = [
      await write(group, room.classmate, "Bad words"),
      await write(group, room.classmate, "More of them"),
    ];
    await reporter.messageReports.report({ messageId: bad });
    await reporter.messageReports.report({ messageId: other });
    const unread = ({ id }: TestUser) =>
      db.notification.count({ where: { intendedForId: id, readAt: null } });
    expect([await unread(admin), await unread(second)]).toEqual([2, 2]);

    await office.messageReports.decide({ messageId: bad, decision: "KEPT" });
    expect([await unread(admin), await unread(second)]).toEqual([1, 1]);
    expect(await unread(room.student)).toBe(1);
  });

  it("can leave the message as it is", async () => {
    const fine = await write(group, room.classmate, "Quite normal");
    await reporter.messageReports.report({ messageId: fine });
    await office.messageReports.decide({ messageId: fine, decision: "KEPT" });
    expect(await seenBy(room.outsider, fine)).toMatchObject({
      content: "Quite normal",
    });
    expect(await inBell(room.student)).toEqual([
      "The college looked at the message you reported",
    ]);
    expect(await done()).toMatchObject([{ id: fine, decision: "KEPT" }]);
  });

  it("is still possible when the writer deletes the message first", async () => {
    const bad = await write(group, room.classmate, "Bad words");
    await reporter.messageReports.report({ messageId: bad });
    await (await as(room.classmate)).chat.deleteMessage({ messageId: bad });
    expect(await open()).toMatchObject([
      { isGone: true, message: { content: "Bad words" } },
    ]);
  });

  it("forgets the words of a deleted message after 90 days", async () => {
    const old = await write(group, room.classmate, "Old words");
    const recent = await write(group, room.classmate, "Recent words");
    const kept = await write(group, room.classmate, "Kept words");
    for (const messageId of [old, recent, kept]) {
      await reporter.messageReports.report({ messageId });
      await office.messageReports.decide({
        messageId,
        decision: messageId === kept ? "KEPT" : "DELETED",
      });
    }
    await db.messageReport.updateMany({
      where: { messageId: { in: [old, kept] } },
      data: { decidedAt: new Date(Date.now() - 91 * 24 * 60 * 60 * 1_000) },
    });
    await forgetReportedMessages.run(
      {},
      {
        ...{ db, jobId: "test", attempt: 1 },
        reportProgress: () => Promise.resolve(),
      },
    );
    const words = async (id: string) =>
      (await db.message.findUniqueOrThrow({ where: { id } })).content;
    expect(await words(old)).toBe("");
    expect(await words(recent)).toBe("Recent words");
    expect(await words(kept)).toBe("Kept words");
    expect((await seenBy(room.classmate, old))?.byCollege).toBe(true);
  });
});
