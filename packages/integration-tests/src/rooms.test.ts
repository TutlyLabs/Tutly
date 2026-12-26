import { randomUUID } from "node:crypto";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { forgetReportedMessages } from "@tutly/api/jobs/forget-reported-messages";
import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { Known } from "./harness/procedures";
import type { Api } from "./harness/session";
import { expectError } from "./harness/expect";
import {
  createClassroom,
  createOrganization,
  createUser,
} from "./harness/factories";
import { useFeatureSwitches } from "./harness/feature-switches";
import { asksFor, call, inputFor, procedures } from "./harness/procedures";
import { as } from "./harness/session";
import { changed, createWalk, told } from "./harness/walk";

const EVENING = new Date("2026-12-16T19:00:00+05:30");
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const ADULT = new Date("2005-01-10");
const NAME = "Zither night shift";

useFeatureSwitches("shared");

let room: Classroom;
let people: TestUser[];
let ananya: Api;
let kabir: Api;
let roomId: string;
let key: string;

const at = (ms: number) => vi.setSystemTime(EVENING.getTime() + ms);
const born = (user: TestUser, dateOfBirth: Date | null) =>
  db.profile.upsert({
    where: { userId: user.id },
    create: { userId: user.id, dateOfBirth },
    update: { dateOfBirth },
  });
const friend = async () => {
  const user = await createUser(room.organization);
  await born(user, ADULT);
  return user;
};
/** The room as somebody sees it. */
async function seen(api: Api, id = roomId) {
  const page = await api.rooms.get({ roomId: id });
  if (page.isClosed) throw new Error("closed");
  return page;
}
const seatOf = async (api: Api, { id }: TestUser) =>
  (await seen(api)).people.find((one) => one.id === id);
/** A focus session, as the device of a student sends it. */
const focus = ({ id }: TestUser, more: object = {}) =>
  db.focusSession.create({
    data: {
      id: randomUUID(),
      userId: id,
      revision: 1,
      title: "Experiment 8",
      startedAt: new Date(),
      endsAt: new Date(Date.now() + 25 * MINUTE),
      lengthSec: 25 * 60,
      restSec: 5 * 60,
      ...more,
    },
  });

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: EVENING });
  room = await createClassroom();
});
afterAll(() => vi.useRealTimers());

beforeEach(async () => {
  at(0);
  people = await Promise.all([friend(), friend()]);
  [ananya, kabir] = (await Promise.all(
    people.map((one) => as(one, { isUnlimited: true })),
  )) as [Api, Api];
  ({ id: roomId } = await ananya.rooms.make({
    name: NAME,
    purpose: "DBMS",
    startsAt: new Date(EVENING.getTime() + HOUR),
  }));
  key = (await seen(ananya)).link!.key;
});

describe("the link of a room", () => {
  it("lets friends of the same college in, for a day", async () => {
    expect(await kabir.rooms.invite({ key })).toMatchObject({
      name: NAME,
      purpose: "DBMS",
      isMember: false,
      isFull: false,
      people: [{ coming: true }],
    });
    await kabir.rooms.take({ key });
    expect(await kabir.rooms.list()).toMatchObject([
      { id: roomId, coming: true, people: [{ id: people[0]!.id }] },
    ]);

    const refusal = {
      code: "NOT_FOUND",
      message: "This link does not work any more",
    };
    const elsewhere = await as(await createUser(await createOrganization()));
    await expect(elsewhere.rooms.invite({ key })).rejects.toMatchObject(
      refusal,
    );
    await expect(elsewhere.rooms.take({ key })).rejects.toMatchObject(refusal);
    await expect(
      kabir.rooms.invite({ key: "no-such-room" }),
    ).rejects.toMatchObject(refusal);

    // They meet in an hour, and a day later it is over.
    at(25 * HOUR + 1);
    const late = await as(await friend());
    await expect(late.rooms.take({ key })).rejects.toMatchObject(refusal);
    expect((await seen(ananya)).link).toBeNull();
    const next = await kabir.rooms.renewLink({ roomId });
    expect(next.key).not.toBe(key);
    await expect(late.rooms.take({ key })).rejects.toMatchObject(refusal);
    await late.rooms.take({ key: next.key });
  });

  it("has eight seats, also when two take the last one together", async () => {
    const others = await Promise.all(Array.from({ length: 8 }, friend));
    const apis = await Promise.all(others.map((one) => as(one)));
    for (const api of apis.slice(0, 6)) await api.rooms.take({ key });
    const last = await Promise.allSettled(
      apis.slice(6).map((api) => api.rooms.take({ key })),
    );
    expect(last.map(({ status }) => status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    expect((await seen(ananya)).people).toHaveLength(8);
    expect(await kabir.rooms.invite({ key })).toMatchObject({ isFull: true });
  });

  it("never lets somebody back in who was taken out", async () => {
    const [ana, kab] = people as [TestUser, TestUser];
    await kabir.rooms.take({ key });
    await expectError(
      kabir.rooms.takeOut({ roomId, userId: ana.id }),
      "FORBIDDEN",
    );
    await ananya.rooms.takeOut({ roomId, userId: kab.id });
    await expectError(kabir.rooms.get({ roomId }), "NOT_FOUND");
    await expectError(kabir.rooms.take({ key }), "NOT_FOUND");
    at(30 * HOUR);
    const next = await ananya.rooms.renewLink({ roomId });
    await expectError(kabir.rooms.invite({ key: next.key }), "NOT_FOUND");
    await expectError(kabir.rooms.take({ key: next.key }), "NOT_FOUND");
  });
});

describe("what friends see of each other", () => {
  beforeEach(() => kabir.rooms.take({ key }));

  it("is only what was started in the room", async () => {
    const kab = people[1]!;
    expect(await seatOf(ananya, kab)).toMatchObject({ seat: "AWAY" });
    // Something private runs already when they come in.
    await focus(kab, { title: "Letter to the doctor" });
    await kabir.rooms.sit({ roomId });
    expect(await seatOf(ananya, kab)).toMatchObject({
      seat: "HERE",
      doing: null,
    });

    at(MINUTE);
    const { id } = await focus(kab, { title: "Assignment 8", roomId });
    expect(await seatOf(ananya, kab)).toMatchObject({
      seat: "FOCUS",
      doing: "Assignment 8",
    });
    // The screen of the phone is dark, and the timer runs.
    at(20 * MINUTE);
    expect(await seatOf(ananya, kab)).toMatchObject({ seat: "FOCUS" });
    at(28 * MINUTE);
    expect(await seatOf(ananya, kab)).toMatchObject({ seat: "BREAK" });
    at(40 * MINUTE);
    expect(await seatOf(ananya, kab)).toMatchObject({
      seat: "AWAY",
      doing: null,
    });

    at(20 * MINUTE);
    await db.focusSession.update({
      where: { userId_id: { userId: kab.id, id } },
      data: { pausedAt: new Date() },
    });
    await kabir.rooms.sit({ roomId });
    expect(await seatOf(ananya, kab)).toMatchObject({ seat: "BREAK" });
    await kabir.rooms.getUp({ roomId });
    expect(await seatOf(ananya, kab)).toMatchObject({
      seat: "AWAY",
      doing: null,
    });
  });

  it("has one number for all, and none beside a name", async () => {
    const [ana, kab] = people as [TestUser, TestUser];
    await focus(ana, { roomId });
    await focus(kab, { roomId });
    // Not in this room, and by somebody who is not in it.
    await focus(kab);
    await focus(await friend(), { roomId });
    at(10 * MINUTE);
    await db.todo.create({
      data: {
        id: randomUUID(),
        userId: kab.id,
        title: "Joins",
        doneAt: new Date(),
        revision: 1,
      },
    });
    expect(await seen(ananya)).toMatchObject({
      together: { minutes: 0, goalHours: 30 },
      doneTonight: 1,
    });
    at(26 * MINUTE);
    const page = await seen(ananya);
    expect(page.together.minutes).toBe(50);
    for (const person of page.people)
      expect(Object.keys(person).sort()).toEqual(
        ["coming", "doing", "id", "image", "name", "seat"].sort(),
      );
  });
});

describe("the timer of a room", () => {
  beforeEach(() => kabir.rooms.take({ key }));
  const round = { minutes: 25, rest: 5 };

  it("belongs to the host, and the longest one there takes over", async () => {
    const [ana, kab] = people as [TestUser, TestUser];
    await ananya.rooms.sit({ roomId });
    await kabir.rooms.sit({ roomId });
    expect((await seen(kabir)).hostId).toBe(ana.id);
    await expectError(kabir.rooms.start({ roomId, ...round }), "FORBIDDEN");
    await ananya.rooms.start({ roomId, ...round });
    const { timer } = await seen(kabir);
    expect(timer).toEqual({
      startedAt: EVENING,
      endsAt: new Date(EVENING.getTime() + 25 * MINUTE),
      restSec: 300,
    });
    at(MINUTE);
    await ananya.rooms.start({ roomId, minutes: 60, rest: 5 });
    expect((await seen(kabir)).timer).toEqual(timer);

    await ananya.rooms.getUp({ roomId });
    expect((await seen(kabir)).hostId).toBe(kab.id);
    await kabir.rooms.end({ roomId });
    expect((await seen(kabir)).timer!.endsAt).toEqual(new Date());
    await kabir.rooms.start({ roomId, ...round });
    // Who made it is the host again.
    await ananya.rooms.sit({ roomId });
    expect((await seen(kabir)).hostId).toBe(ana.id);
  });

  it("closes the chat for everything one can do in it", async () => {
    await ananya.rooms.sit({ roomId });
    const { id } = await kabir.rooms.say({ roomId, text: "Chai later?" });
    await ananya.rooms.like({ messageId: id, on: true });
    expect(await kabir.rooms.messages({ roomId })).toMatchObject([
      { text: "Chai later?", likes: 1, isLiked: false },
    ]);
    await ananya.rooms.start({ roomId, ...round });
    const closed = [
      () => kabir.rooms.messages({ roomId }),
      () => kabir.rooms.say({ roomId, text: "Psst" }),
      () => ananya.rooms.like({ messageId: id, on: false }),
      () => kabir.rooms.unsay({ messageId: id }),
    ];
    for (const act of closed) await expectError(act(), "FORBIDDEN");
    at(25 * MINUTE);
    expect(await kabir.rooms.messages({ roomId })).toMatchObject([
      { likes: 1 },
    ]);
    await expectError(ananya.rooms.unsay({ messageId: id }), "NOT_FOUND");
    await kabir.rooms.unsay({ messageId: id });
    expect(await ananya.rooms.messages({ roomId })).toMatchObject([
      { text: "", isDeleted: true },
    ]);
  });
});

describe("a room at night", () => {
  const TEN = 3 * HOUR;

  it("is closed for students under 18, and for an unknown age", async () => {
    const kab = people[1]!;
    await kabir.rooms.take({ key });
    await born(kab, new Date("2010-05-01"));
    at(TEN - 1);
    expect(await kabir.rooms.get({ roomId })).toMatchObject({
      isClosed: false,
    });
    at(TEN);
    const morning = new Date("2026-12-17T06:00:00+05:30");
    expect(await kabir.rooms.get({ roomId })).toEqual({
      isClosed: true,
      name: NAME,
      opensAt: morning,
      isAgeKnown: true,
    });
    for (const act of [
      () => kabir.rooms.sit({ roomId }),
      () => kabir.rooms.start({ roomId, minutes: 25, rest: 5 }),
      () => kabir.rooms.messages({ roomId }),
      () => kabir.rooms.say({ roomId, text: "Still up?" }),
    ])
      await expectError(act(), "FORBIDDEN");
    await born(kab, null);
    expect(await kabir.rooms.get({ roomId })).toMatchObject({
      isClosed: true,
      isAgeKnown: false,
    });
    expect((await seen(ananya)).people).toHaveLength(2);
    vi.setSystemTime(morning);
    expect(await kabir.rooms.get({ roomId })).toMatchObject({
      isClosed: false,
    });
  });

  it("is open when the college says so, and rooms can be off", async () => {
    await kabir.rooms.take({ key });
    await born(people[1]!, new Date("2010-05-01"));
    at(TEN);
    const set = async (modules: object) => {
      await db.organization.update({
        where: { id: room.organization.id },
        data: { modules },
      });
      return as(people[1]!);
    };
    const free = await set({ rooms_at_night: true });
    expect(await free.rooms.get({ roomId })).toMatchObject({ isClosed: false });
    const off = await set({ rooms: false });
    await expectError(off.rooms.list(), "FORBIDDEN");
    await set({});
  });
});

describe("a report from a room", () => {
  it("reaches the college without a message, and keeps the last ones", async () => {
    const [, kab] = people as [TestUser, TestUser];
    await kabir.rooms.take({ key });
    await ananya.rooms.say({ roomId, text: "Please stop" });
    const report = { roomId, userId: kab.id, reason: "Not kind" };
    expect(await ananya.rooms.report(report)).toEqual({ isNew: true });
    expect(await ananya.rooms.report(report)).toEqual({ isNew: false });
    // It is no message of the room.
    expect(await ananya.rooms.messages({ roomId })).toHaveLength(1);

    await ananya.rooms.leave({ roomId });
    await kabir.rooms.leave({ roomId });
    const admin = await as(
      await createUser(room.organization, { role: "ADMIN" }),
    );
    const { items } = await admin.messageReports.list({});
    const item = items.find(({ message }) => message.sender.id === kab.id);
    expect(item).toMatchObject({
      message: {
        type: "ACTIVITY",
        metadata: {
          reportedPerson: true,
          last: [{ text: "Please stop", by: people[0]!.name }],
        },
      },
      reports: [{ reason: "Not kind" }],
    });
    await admin.messageReports.decide({
      messageId: item!.id,
      decision: "KEPT",
    });
    const kept = () =>
      db.message.findUniqueOrThrow({ where: { id: item!.id } });
    const forget = () =>
      forgetReportedMessages.run(
        {},
        {
          ...{ db, jobId: "test", attempt: 1 },
          reportProgress: () => Promise.resolve(),
        },
      );
    at(89 * DAY);
    await forget();
    expect(JSON.stringify((await kept()).metadata)).toContain("Please stop");
    at(91 * DAY);
    await forget();
    expect((await kept()).metadata).toEqual({ reportedPerson: true });
  });
});

describe("a report after somebody has gone", () => {
  const stranger = async () => as(await friend(), { isUnlimited: true });
  const seenBy = async (name: string) => {
    const admin = await as(
      await createUser(room.organization, { role: "ADMIN" }),
    );
    const { items } = await admin.messageReports.list({ limit: 50 });
    const item = items.find(({ message }) => message.sender.name === name);
    return (item?.message.metadata as { last: { text: string }[] } | undefined)
      ?.last;
  };

  it("works for whoever was taken out, for 30 days", async () => {
    const [ana, kab] = people as [TestUser, TestUser];
    await kabir.rooms.take({ key });
    at(MINUTE);
    await ananya.rooms.say({ roomId, text: "Nobody wants you here" });
    at(2 * MINUTE);
    await ananya.rooms.takeOut({ roomId, userId: kab.id });
    at(3 * MINUTE);
    await ananya.rooms.say({ roomId, text: "Good, they are out" });
    // Somebody who came later is not known to them.
    const late = await stranger();
    await late.rooms.take({ key });

    at(29 * DAY);
    await expectError(kabir.rooms.get({ roomId }), "NOT_FOUND");
    expect(await kabir.rooms.past()).toEqual([
      {
        id: roomId,
        name: NAME,
        goneAt: new Date(EVENING.getTime() + 2 * MINUTE),
        isOut: true,
      },
    ]);
    expect(await kabir.rooms.met({ roomId })).toMatchObject([{ id: ana.id }]);
    const report = { roomId, userId: ana.id };
    expect(await kabir.rooms.report(report)).toEqual({ isNew: true });
    expect(await seenBy(ana.name)).toMatchObject([
      { text: "Nobody wants you here" },
    ]);
    at(31 * DAY);
    expect(await kabir.rooms.past()).toEqual([]);
    await expectError(kabir.rooms.met({ roomId }), "NOT_FOUND");
    await expectError(kabir.rooms.report(report), "NOT_FOUND");
  });

  it("is about somebody who left first as well", async () => {
    const kab = people[1]!;
    await kabir.rooms.take({ key });
    await kabir.rooms.say({ roomId, text: "Something unkind" });
    at(MINUTE);
    await kabir.rooms.leave({ roomId });
    at(2 * MINUTE);
    await ananya.rooms.say({ roomId, text: "What was that?" });
    const report = { roomId, userId: kab.id };
    expect(await ananya.rooms.report(report)).toEqual({ isNew: true });
    expect(await seenBy(kab.name)).toMatchObject([
      { text: "Something unkind" },
    ]);
    // Both have gone, and the room is closed.
    await ananya.rooms.leave({ roomId });
    expect(await ananya.rooms.past()).toMatchObject([{ isOut: false }]);
    expect(await ananya.rooms.met({ roomId })).toMatchObject([{ id: kab.id }]);
    expect(await kabir.rooms.met({ roomId })).toHaveLength(1);
  });

  it("is no way for a stranger to learn of a room", async () => {
    await kabir.rooms.take({ key });
    const other = await stranger();
    const refusal = { code: "NOT_FOUND", message: "Room not found" };
    for (const id of [roomId, randomUUID()]) {
      const report = { roomId: id, userId: people[1]!.id };
      await expect(other.rooms.report(report)).rejects.toMatchObject(refusal);
      await expect(other.rooms.met({ roomId: id })).rejects.toMatchObject(
        refusal,
      );
    }
    expect(await other.rooms.past()).toEqual([]);
    // Neither can a member report somebody who was never there.
    await expect(
      kabir.rooms.report({ roomId, userId: room.outsider.id }),
    ).rejects.toMatchObject(refusal);
  });
});

describe("the number of rooms of a person", () => {
  it("holds when two links are taken at once", async () => {
    await db.chatGroup.createMany({
      data: Array.from({ length: 19 }, (_, index) => ({
        id: `${roomId}-${index}`,
        name: NAME,
        type: "ROOM" as const,
        createdById: people[1]!.id,
      })),
    });
    await db.groupMember.createMany({
      data: Array.from({ length: 19 }, (_, index) => ({
        groupId: `${roomId}-${index}`,
        userId: people[1]!.id,
      })),
    });
    const second = await ananya.rooms.make({
      name: NAME,
      purpose: "",
      startsAt: null,
    });
    const other = (await seen(ananya, second.id)).link!.key;
    const taken = await Promise.allSettled(
      [key, other].map((one) => kabir.rooms.take({ key: one })),
    );
    expect(taken.map(({ status }) => status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
  });
});

describe("leaving a room for good", () => {
  it("hands it on, and the last one closes it", async () => {
    await kabir.rooms.take({ key });
    await ananya.rooms.leave({ roomId });
    await expectError(ananya.rooms.get({ roomId }), "NOT_FOUND");
    expect(await seen(kabir)).toMatchObject({ isMaker: true });
    await kabir.rooms.leave({ roomId });
    const late = await as(await friend());
    await expectError(late.rooms.take({ key }), "NOT_FOUND");
  });
});

describe("a room of others", () => {
  const use = async () => {
    await kabir.rooms.take({ key });
    await kabir.rooms.sit({ roomId });
    await focus(people[1]!, { title: NAME, roomId });
    const { id: messageId } = await kabir.rooms.say({ roomId, text: NAME });
    return { groupId: roomId, roomId, messageId, key };
  };

  it("changes nothing that anybody else can see", async () => {
    const { walk } = await createWalk(room, NAME);
    // The control: a chat of the college with the same words in it.
    const empty = await walk();
    const mate = await as(room.student, { isUnlimited: true });
    const group = await mate.chat.createGroup({
      name: NAME,
      memberUserIds: [room.classmate.id],
    });
    await mate.chat.sendMessage({ groupId: group.id, content: NAME });
    const first = await walk();
    expect(changed(empty, empty, first)).toEqual(
      expect.arrayContaining([
        "classmate chat.list",
        "classmate chat.getMyGroups",
      ]),
    );
    const second = await walk();
    // Of a student they know, with everything that happens in a room.
    await born(room.student, ADULT);
    const third = await walk();
    const { id } = await mate.rooms.make({
      name: NAME,
      purpose: NAME,
      startsAt: null,
    });
    await mate.rooms.sit({ roomId: id });
    await mate.rooms.say({ roomId: id, text: NAME });
    await use();
    expect(changed(second, third, await walk())).toEqual([]);
  }, 180_000);

  it("does not exist for anybody who knows its ids, nor in the chat of its people", async () => {
    const real = await use();
    const none = {
      groupId: randomUUID(),
      roomId: randomUUID(),
      messageId: randomUUID(),
      key: "no-such-room-2345678",
    };
    const { apis } = await createWalk(room, NAME);
    const student = await as(room.outsider, { isUnlimited: true });
    const names = Object.keys(none);
    const outside = procedures.filter((one) => asksFor(one, names));
    // For its own people the chat has no way in either.
    const chat = outside.filter(({ path }) => !path.startsWith("rooms."));
    expect(chat.length).toBeGreaterThan(15);
    const apart: string[] = [];
    const compare = async (name: string, api: Api, through: typeof outside) => {
      for (const procedure of through) {
        const [own, nothing] = await Promise.all(
          [real, none].map(async (ids) =>
            told(
              await call(
                api,
                procedure,
                inputFor(procedure, {
                  ...ids,
                  id: ids.groupId,
                  userId: people[1]!.id,
                } as Known),
              ),
            ),
          ),
        );
        if (own !== nothing)
          apart.push(`${name} ${procedure.path} ${own} / ${nothing}`);
      }
    };
    // Whoever has the link may come in, so it is left out for the student.
    const isLink = (path: string) => /^rooms\.(invite|take)$/.test(path);
    await compare(
      "student",
      student,
      outside.filter(({ path }) => !isLink(path)),
    );
    for (const [name, api] of Object.entries(apis))
      await compare(
        name,
        api,
        outside.filter(({ path }) => !isLink(path) || name !== "classmate"),
      );
    await compare("friend", kabir, chat);
    expect(apart).toEqual([]);
    expect((await seen(kabir)).people).toHaveLength(2);
  }, 180_000);
});
