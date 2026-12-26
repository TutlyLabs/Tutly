import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { sendDuePushes } from "@tutly/api/lib/notifications/deliver";
import { sendGroup } from "@tutly/api/lib/notifications/group";
import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import {
  createAssignment,
  createClassroom,
  createSubmission,
  createUser,
} from "./harness/factories";
import { as } from "./harness/session";

/** A time in India, so many days from today. */
const india = (daysAhead: number, time: string) => {
  const day = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1_000);
  return new Date(`${day.toISOString().slice(0, 10)}T${time}:00+05:30`);
};
const NOON = india(2, "12:00");
const NIGHT = india(2, "23:00");
const MIDNIGHT = india(3, "00:30");
const MORNING = india(3, "08:20");

let owner: Api;
let room: Classroom;
let instructor: Api;

const release = (everyone: boolean) =>
  owner.notificationSettings.setAudience({ everyone, testUsernames: [] });

beforeAll(async () => {
  owner = await as(await createUser(null, { role: "SUPER_ADMIN" }));
});

beforeEach(async () => {
  await release(true);
  room = await createClassroom();
  instructor = await as(room.instructor);
});

// Files in one worker share a database.
afterAll(() => release(false));

const waiting = () =>
  db.events.count({ where: { announceToCourseId: room.course.id } });

/** Recording happens after the action has returned. */
const recorded = (count: number) =>
  vi.waitFor(async () => expect(await waiting()).toBe(count), {
    timeout: 10_000,
  });

const addClasses = async (...titles: string[]) => {
  const before = await waiting();
  for (const classTitle of titles) {
    await instructor.classes.createClass({
      classTitle,
      courseId: room.course.id,
      videoLink: "https://www.youtube.com/watch?v=test",
      videoType: "YOUTUBE",
    });
  }
  await recorded(before + titles.length);
};

const sendClasses = (now = NOON) =>
  sendGroup(db, "CLASS_CREATED", room.course.id, now);

const inbox = async (user: TestUser) =>
  (await (await as(user)).notifications.getNotifications()).map(
    ({ message }) => message,
  );

const addPhone = (user: TestUser) =>
  db.deviceToken.create({
    data: { userId: user.id, token: user.username, platform: "ANDROID" },
  });

const createPhones = () => {
  const rung: Array<{ token: string; title: string }> = [];
  const send = (now: Date) =>
    sendDuePushes(db, {
      now: () => now,
      senders: {
        IOS: null,
        ANDROID: (targets) => {
          for (const { token, message } of targets) {
            rung.push({ token, title: message.title });
          }
          return Promise.resolve(targets.map(() => "sent" as const));
        },
      },
    });
  return { rung, send };
};

describe("who is told", () => {
  it("sends one message per student for several new classes, and none to anyone else", async () => {
    await addClasses("Loops", "Lists", "Files");
    await sendClasses();

    const expected = [`3 new classes: In ${room.course.title}`];
    expect(await inbox(room.student)).toEqual(expected);
    expect(await inbox(room.classmate)).toEqual(expected);
    for (const other of [room.outsider, room.mentor, room.instructor]) {
      expect(await inbox(other)).toEqual([]);
    }
  });

  it("groups published scores and shows them only to the student they belong to", async () => {
    const second = await createAssignment(room.cls);
    const submissions = await Promise.all([
      createSubmission(room.enrollment, room.assignment),
      createSubmission(room.enrollment, second),
    ]);
    for (const { id: submissionId } of submissions) {
      await instructor.points.addPoints({
        submissionId,
        marks: [{ category: "OTHER", score: 5 }],
      });
    }
    await recorded(2);
    await sendGroup(db, "ASSIGNMENT_REVIEWED", room.course.id, NOON);

    expect(await inbox(room.student)).toEqual([
      `2 scores published: In ${room.course.title}`,
    ]);
    expect(await inbox(room.classmate)).toEqual([]);
  });
});

describe("the owner's switch", () => {
  it("tells nobody before it is released", async () => {
    await release(false);
    await instructor.classes.createClass({
      classTitle: "Too early",
      courseId: room.course.id,
      videoLink: "https://www.youtube.com/watch?v=test",
      videoType: "YOUTUBE",
    });
    await sendClasses();
    expect(await inbox(room.student)).toEqual([]);
    expect(await waiting()).toBe(0);
  });

  it("drops what is waiting when it is turned off", async () => {
    await addPhone(room.student);
    await addClasses("Already in the app");
    await sendClasses();
    await addClasses("Still waiting");

    await owner.notificationSettings.setSending({ enabled: false });
    expect(await waiting()).toBe(0);
    await owner.notificationSettings.setSending({ enabled: true });

    await sendClasses();
    const phones = createPhones();
    await phones.send(NOON);
    expect(await inbox(room.student)).toHaveLength(1);
    expect(phones.rung).toEqual([]);
  });
});

describe("phones", () => {
  it("stay silent at night and get one summary in the morning", async () => {
    await addPhone(room.student);
    await addPhone(room.classmate);
    await addClasses("Evening class");
    await sendClasses(NIGHT);
    const { id: submissionId } = await createSubmission(
      room.enrollment,
      room.assignment,
    );
    await instructor.points.addPoints({
      submissionId,
      marks: [{ category: "OTHER", score: 5 }],
    });
    await recorded(1);
    await sendGroup(db, "ASSIGNMENT_REVIEWED", room.course.id, NIGHT);
    expect(await inbox(room.student)).toHaveLength(2);

    const phones = createPhones();
    await phones.send(NIGHT);
    await phones.send(MIDNIGHT);
    expect(phones.rung).toEqual([]);

    await phones.send(MORNING);
    expect(phones.rung).toHaveLength(2);
    expect(phones.rung).toEqual(
      expect.arrayContaining([
        { token: room.student.username, title: "2 new updates" },
        { token: room.classmate.username, title: "New class" },
      ]),
    );
  });
});

describe("the own choices", () => {
  const kindsOf = async (api: Api) =>
    Object.fromEntries(
      (await api.notificationSettings.getMine()).kinds.map(({ kind, isOn }) => [
        kind,
        isOn,
      ]),
    );

  it("keep a kind off the phone, but not from behind the bell", async () => {
    await addPhone(room.student);
    await addPhone(room.classmate);
    const student = await as(room.student);
    expect(await kindsOf(student)).toMatchObject({ classes: true });
    await student.notificationSettings.setKind({
      kind: "classes",
      isOn: false,
    });
    // Twice changes nothing.
    await student.notificationSettings.setKind({
      kind: "classes",
      isOn: false,
    });
    expect(await kindsOf(student)).toMatchObject({
      classes: false,
      marks: true,
    });

    await addClasses("Quiet one");
    await sendClasses();
    const phones = createPhones();
    await phones.send(NOON);
    expect(phones.rung.map(({ token }) => token)).toEqual([
      room.classmate.username,
    ]);
    expect(await inbox(room.student)).toHaveLength(1);
  });

  it("bring back what an older app has hidden completely", async () => {
    const student = await as(room.student);
    await student.notificationSettings.setMine({
      ...{ event: "CLASS_CREATED", channel: "NOTIFICATION", enabled: false },
    });
    expect(await kindsOf(student)).toMatchObject({ classes: false });
    await student.notificationSettings.setKind({ kind: "classes", isOn: true });
    const { events } = await student.notificationSettings.getMine();
    expect(events.find(({ event }) => event === "CLASS_CREATED")).toMatchObject(
      { inApp: true, push: true },
    );
  });

  it("let the phone ring at night, only for those who want it", async () => {
    await addPhone(room.student);
    await addPhone(room.classmate);
    const student = await as(room.student);
    expect((await student.notificationSettings.getMine()).quiet).toEqual({
      ...{ start: 22 * 60, end: 8 * 60, isOn: true },
    });
    await student.notificationSettings.setQuiet({ isOn: false });

    await addClasses("Late class");
    await sendClasses(NIGHT);
    const phones = createPhones();
    await phones.send(NIGHT);
    expect(phones.rung.map(({ token }) => token)).toEqual([
      room.student.username,
    ]);
    await phones.send(MORNING);
    expect(phones.rung.map(({ token }) => token)).toEqual([
      room.student.username,
      room.classmate.username,
    ]);
  });
});

describe("two servers at the same time", () => {
  it("send every message once, in the app and on the phone", async () => {
    await addPhone(room.student);
    await addPhone(room.classmate);
    await addClasses("Together");
    await Promise.all([sendClasses(), sendClasses()]);
    expect(await inbox(room.student)).toHaveLength(1);
    expect(await inbox(room.classmate)).toHaveLength(1);

    const phones = createPhones();
    await Promise.all(Array.from({ length: 4 }, () => phones.send(NOON)));
    expect(phones.rung.map(({ token }) => token).sort()).toEqual(
      [room.student.username, room.classmate.username].sort(),
    );
  });
});
