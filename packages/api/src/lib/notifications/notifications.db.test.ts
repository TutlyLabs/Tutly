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

import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";

import type { TRPCContext } from "../../trpc";
import type { PushTarget } from "../push/types";
import type { AnnouncedEvent } from "./announce";
import type { GroupedEvent } from "./settings";

vi.mock("server-only", () => ({}));
vi.mock("../../jobs/enqueue", async (load) => ({
  ...(await load<object>()),
  enqueueAndForget: vi.fn(() => Promise.resolve()),
}));

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const url = process.env.TEST_DATABASE_URL;
const isMissing = !url && !process.env.CI;
const eventually = (check: () => Promise<void>) =>
  vi.waitFor(check, { timeout: 10_000, interval: 50 });
const tag = randomUUID().slice(0, 8);
const MINUTE = 60_000;
const NOON = new Date("2026-12-28T12:00:00+05:30");
const MORNING = new Date("2026-12-29T08:20:00+05:30");

describe.skipIf(isMissing)("notifications against a real database", () => {
  let db: Db;
  let announce: (db: Db, event: AnnouncedEvent) => void;
  let group: typeof import("./group");
  let settings: typeof import("./settings");
  let sendDuePushes: (typeof import("./deliver"))["sendDuePushes"];
  const ids: Record<string, string> = {};
  let courseId: string;

  const user = async (
    name: string,
    organizationId: string,
    data: {
      role?: "STUDENT" | "MENTOR" | "INSTRUCTOR";
      disabledAt?: Date;
    } = {},
  ) => {
    const row = await db.user.create({
      data: {
        name,
        username: `${name}-${tag}`,
        email: `${name}-${tag}@example.com`,
        organizationId,
        ...data,
      },
    });
    ids[name] = row.id;
  };
  const enrol = (name: string, course: string, endDate?: Date) =>
    db.enrolledUsers.create({
      data: { username: `${name}-${tag}`, courseId: course, endDate },
    });
  const addClass = (title: string, course = courseId, status = "READY") =>
    db.class.create({
      data: {
        title,
        course: { connect: { id: course } },
        video: {
          create: { videoType: "HLS", status: status as "READY" },
        },
      },
    });
  const addSubmission = async (name: string, title: string) => {
    const enrolment = await db.enrolledUsers.findFirstOrThrow({
      where: { username: `${name}-${tag}`, courseId },
    });
    const assignment = await db.attachment.create({
      data: { title, attachmentType: "ASSIGNMENT", courseId },
    });
    return db.submission.create({
      data: {
        attachmentId: assignment.id,
        enrolledUserId: enrolment.id,
        status: "SUBMITTED",
        points: { create: { category: "OTHER", score: 7 } },
      },
    });
  };

  /** Other test files may use the same database at the same time. */
  const waitingEvents = () => ({
    announceToCourseId: {
      in: [courseId, ids.otherCourse!, ids.draftCourse!],
    },
  });
  const duePushes = () => ({
    intendedForId: { in: Object.values(ids) },
    pushAfter: { not: null },
  });

  /** Records an event as if it happened at `at`. */
  const happen = async (
    type: GroupedEvent,
    objectId: string,
    at = NOON,
    course = courseId,
  ) => {
    announce(db, {
      type,
      objectId,
      courseId: course,
      causedById: ids.teacher!,
    });
    const event = {
      eventCategoryDataId: objectId,
      eventCategory: settings.CATEGORY_OF[type],
    };
    await eventually(async () =>
      expect(await db.events.count({ where: event })).toBe(1),
    );
    await db.events.updateMany({ where: event, data: { createdAt: at } });
  };
  const send = (type: GroupedEvent, at = NOON, course = courseId) =>
    group.sendGroup(db, type, course, new Date(at.getTime() + 3 * MINUTE));
  const inbox = async (name: string) =>
    (
      await db.notification.findMany({
        where: { intendedForId: ids[name] },
        orderBy: { createdAt: "asc" },
      })
    ).map((n) => n.message);
  const everyone = async () => {
    const rows = await db.notification.findMany({
      where: { intendedFor: { username: { endsWith: `-${tag}` } } },
      select: { intendedFor: { select: { name: true } } },
    });
    return rows.map((row) => row.intendedFor.name).sort();
  };

  const callerFor = async (name: string, role?: "SUPER_ADMIN") => {
    const { createCaller } = await import("../../root");
    const row = await db.user.findUniqueOrThrow({
      where: { id: ids[name] },
      include: { organization: true, adminForCourses: true },
    });
    return createCaller({
      db,
      session: {
        user: { ...row, ...(role && { role }) } as SessionUser,
        session: null,
      },
      token: null,
      source: "test",
      headers: new Headers(),
      authMethod: "session",
    } satisfies TRPCContext).notificationSettings;
  };

  const clearSwitches = () =>
    db.featureFlag.deleteMany({
      where: { key: { startsWith: "notifications" } },
    });

  const phones = () => {
    const delivered: PushTarget[] = [];
    const sender = vi.fn((targets: readonly PushTarget[]) => {
      delivered.push(...targets);
      return Promise.resolve(targets.map(() => "sent" as const));
    });
    return { delivered, senders: { ANDROID: sender, IOS: null } };
  };

  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", url);
    vi.stubEnv("REDIS_URL", "");
    ({ db } = await import("@tutly/db"));
    ({ announce } = await import("./announce"));
    group = await import("./group");
    settings = await import("./settings");
    ({ sendDuePushes } = await import("./deliver"));

    const [org, other] = await Promise.all(
      ["a", "b"].map((n) =>
        db.organization.create({ data: { name: n, orgCode: `${n}-${tag}` } }),
      ),
    );
    await user("teacher", org!.id, { role: "INSTRUCTOR" });
    await user("mentor", org!.id, { role: "MENTOR" });
    for (const name of ["ann", "bob", "elsewhere", "finished"]) {
      await user(name, org!.id);
    }
    await user("disabled", org!.id, { disabledAt: new Date() });
    await db.user.update({ where: { id: ids.bob }, data: { banned: null } });
    await user("stranger", other!.id);

    const newCourse = async (isPublished: boolean) =>
      (
        await db.course.create({
          data: { title: "Python", createdById: ids.teacher!, isPublished },
        })
      ).id;
    courseId = await newCourse(true);
    ids.otherCourse = await newCourse(true);
    ids.draftCourse = await newCourse(false);
    const active = ["teacher", "mentor", "ann", "bob", "disabled", "stranger"];
    for (const name of active) await enrol(name, courseId);
    await enrol("finished", courseId, new Date("2026-01-01"));
    await enrol("elsewhere", ids.otherCourse);
    await enrol("ann", ids.draftCourse);
    for (const name of ["ann", "bob"]) {
      await db.deviceToken.create({
        data: {
          userId: ids[name]!,
          token: `${name}-${tag}`,
          platform: "ANDROID",
        },
      });
    }
  });

  beforeEach(async () => {
    const mine = { username: { endsWith: `-${tag}` } };
    await db.notification.deleteMany({ where: { intendedFor: mine } });
    await db.events.deleteMany({ where: { causedBy: mine } });
    await db.user.updateMany({
      where: mine,
      data: { notificationsOff: [], phoneOff: [] },
    });
    await clearSwitches();
    await settings.setAudience(db, { everyone: true, testUserIds: [] });
  });

  afterAll(async () => {
    const mine = { username: { endsWith: `-${tag}` } };
    const course = { createdBy: mine };
    await db.notification.deleteMany({ where: { intendedFor: mine } });
    await db.point.deleteMany({
      where: { submissions: { assignment: { course } } },
    });
    await db.submission.deleteMany({ where: { assignment: { course } } });
    await db.attachment.deleteMany({ where: { course } });
    await db.class.deleteMany({ where: { course } });
    await db.enrolledUsers.deleteMany({ where: { user: mine } });
    await db.course.deleteMany({ where: course });
    await db.events.deleteMany({ where: { causedBy: mine } });
    await db.user.deleteMany({ where: mine });
    await db.organization.deleteMany({
      where: { orgCode: { endsWith: `-${tag}` } },
    });
    await db.$disconnect();
    vi.unstubAllEnvs();
  });

  describe("who is told", () => {
    it("tells active students of the course and nobody else", async () => {
      const cls = await addClass("Loops");
      await happen("CLASS_CREATED", cls.id);
      await send("CLASS_CREATED");
      expect(await everyone()).toEqual(["ann", "bob"]);
      expect(await inbox("ann")).toEqual(["New class: Loops in Python"]);
    });

    it("stays silent about a course that is not published", async () => {
      const cls = await addClass("Draft", ids.draftCourse);
      await happen("CLASS_CREATED", cls.id, NOON, ids.draftCourse);
      await send("CLASS_CREATED", NOON, ids.draftCourse);
      expect(await everyone()).toEqual([]);
    });
  });

  describe("no floods", () => {
    it("ignores material that is dated in the past", async () => {
      const cls = await addClass("Old recording");
      announce(db, {
        type: "CLASS_CREATED",
        objectId: cls.id,
        courseId,
        causedById: ids.teacher!,
        datedAt: new Date(Date.now() - 48 * 60 * MINUTE),
      });
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(await db.events.count({ where: waitingEvents() })).toBe(0);
    });

    it("waits while more keeps coming, but not for ever", async () => {
      const cls = await addClass("First");
      await happen("CLASS_CREATED", cls.id);
      const soon = new Date(NOON.getTime() + MINUTE);
      expect(
        (await group.sendGroup(db, "CLASS_CREATED", courseId, soon))
          .checkAgainInMs,
      ).toBe(MINUTE);

      const late = await addClass("Late");
      const later = new Date(NOON.getTime() + 20 * MINUTE);
      await happen("CLASS_CREATED", late.id, later);
      await group.sendGroup(db, "CLASS_CREATED", courseId, later);
      expect(await inbox("ann")).toEqual(["2 new classes: In Python"]);
    });

    it("groups a batch of scores per student and never repeats one", async () => {
      const rows = [
        await addSubmission("ann", "Task 2"),
        await addSubmission("ann", "Task 3"),
        await addSubmission("bob", "Task 2"),
      ];
      for (const row of rows) await happen("ASSIGNMENT_REVIEWED", row.id);
      await send("ASSIGNMENT_REVIEWED");
      expect(await inbox("ann")).toEqual(["2 scores published: In Python"]);
      expect(await inbox("bob")).toEqual(["Score published: Task 2 in Python"]);

      announce(db, {
        type: "ASSIGNMENT_REVIEWED",
        objectId: rows[0]!.id,
        courseId,
        causedById: ids.teacher!,
      });
      await new Promise((resolve) => setTimeout(resolve, 100));
      await send("ASSIGNMENT_REVIEWED", new Date(NOON.getTime() + 60 * MINUTE));
      expect(await inbox("ann")).toHaveLength(1);
    });

    it("waits until a processed video can be watched", async () => {
      const cls = await addClass("Video", courseId, "PROCESSING");
      await happen("CLASS_CREATED", cls.id);
      await send("CLASS_CREATED");
      expect(await everyone()).toEqual([]);

      await db.video.update({
        where: { id: cls.videoId },
        data: { status: "READY" },
      });
      await send("CLASS_CREATED", new Date(NOON.getTime() + 30 * MINUTE));
      expect(await everyone()).toEqual(["ann", "bob"]);
    });
  });

  describe("switches", () => {
    it("respects each person's choice per channel", async () => {
      const change = async (
        name: string,
        channel: "PUSH" | "NOTIFICATION",
        enabled: boolean,
      ) =>
        (await callerFor(name)).setMine({
          event: "CLASS_CREATED",
          channel,
          enabled,
        });
      await change("ann", "NOTIFICATION", false);
      await change("bob", "PUSH", true);
      await change("bob", "PUSH", false);
      const mine = async (name: string) =>
        (await (await callerFor(name)).getMine()).events[0];
      expect(await mine("ann")).toMatchObject({ inApp: false, push: false });
      expect(await mine("bob")).toMatchObject({ inApp: true, push: false });
      const cls = await addClass("Choices");
      await happen("CLASS_CREATED", cls.id);
      await send("CLASS_CREATED");

      expect(await everyone()).toEqual(["bob"]);
      const { delivered, senders } = phones();
      await sendDuePushes(db, {
        senders,
        now: () => new Date(NOON.getTime() + 5 * MINUTE),
      });
      expect(delivered).toEqual([]);

      await change("ann", "NOTIFICATION", true);
      expect(await mine("ann")).toMatchObject({ inApp: true, push: true });
    });

    it("also stops when only the database flag is changed", async () => {
      const cls = await addClass("Flag");
      await happen("CLASS_CREATED", cls.id);
      await send("CLASS_CREATED");
      await db.featureFlag.update({
        where: { key: "notifications" },
        data: { enabled: false },
      });
      const { delivered, senders } = phones();
      await sendDuePushes(db, { senders, now: () => MORNING });
      expect(delivered).toEqual([]);
    });

    it("sends nothing for an event the owner has not turned on", async () => {
      const cls = await addClass("Missed");
      await db.attendance.create({
        data: { username: `ann-${tag}`, classId: cls.id, attended: false },
      });
      const missed: AnnouncedEvent = {
        type: "ATTENDANCE_MISSED",
        objectId: cls.id,
        courseId,
        causedById: ids.teacher!,
      };
      announce(db, missed);
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(await db.events.count({ where: waitingEvents() })).toBe(0);

      await settings.setSending(db, "ATTENDANCE_MISSED", true);
      await happen("ATTENDANCE_MISSED", cls.id);
      await send("ATTENDANCE_MISSED");
      expect(await everyone()).toEqual(["ann"]);
      await db.attendance.deleteMany({ where: { classId: cls.id } });
    });
  });

  describe("a recording that staff sent to who was missing", () => {
    it("is neither held back by the notice nor sent to phones by it", async () => {
      await settings.setSending(db, "ATTENDANCE_MISSED", true);
      const cls = await addClass("Recorded");
      await db.attendance.create({
        data: { username: `ann-${tag}`, classId: cls.id, attended: false },
      });
      await db.notification.create({
        data: {
          intendedForId: ids.ann!,
          causedById: ids.teacher!,
          eventType: "ATTENDANCE_MISSED",
          mediumSent: "NOTIFICATION",
          message: "Sent by staff",
          causedObjects: { classId: cls.id, courseId },
          createdAt: NOON,
        },
      });

      await happen("ATTENDANCE_MISSED", cls.id);
      await send("ATTENDANCE_MISSED");
      expect((await inbox("ann")).sort()).toEqual([
        "Class missed: Recorded in Python",
        "Sent by staff",
      ]);
      // Staff mark theirs with the class, so this one must not carry it.
      expect(
        await db.notification.count({
          where: {
            intendedForId: ids.ann,
            causedObjects: { path: ["classId"], equals: cls.id },
          },
        }),
      ).toBe(1);

      const { delivered, senders } = phones();
      const now = () => new Date(NOON.getTime() + 5 * MINUTE);
      await sendDuePushes(db, { senders, now });
      expect(delivered.map((d) => d.message.title)).toEqual(["Class missed"]);
      await db.attendance.deleteMany({ where: { classId: cls.id } });
    });
  });

  describe("phones", () => {
    it("skips what was already read in the app", async () => {
      const cls = await addClass("Read");
      await happen("CLASS_CREATED", cls.id);
      await send("CLASS_CREATED");
      await db.notification.updateMany({
        where: { intendedForId: ids.ann },
        data: { readAt: new Date() },
      });
      const { delivered, senders } = phones();
      const now = () => new Date(NOON.getTime() + 5 * MINUTE);
      await sendDuePushes(db, { senders, now });
      expect(delivered.map((d) => d.token)).toEqual([`bob-${tag}`]);
    });

    it("tries again after a problem at the push service", async () => {
      const cls = await addClass("Retry");
      await happen("CLASS_CREATED", cls.id);
      await send("CLASS_CREATED");
      const failing = vi.fn((targets: readonly PushTarget[]) =>
        Promise.resolve(targets.map(() => "retry" as const)),
      );
      const at = (minutes: number) => () =>
        new Date(NOON.getTime() + minutes * MINUTE);
      await sendDuePushes(db, {
        senders: { ANDROID: failing, IOS: null },
        now: at(5),
      });
      const { delivered, senders } = phones();
      await sendDuePushes(db, { senders, now: at(6) });
      expect(delivered).toHaveLength(0);
      await sendDuePushes(db, { senders, now: at(11) });
      expect(delivered).toHaveLength(2);
    });
  });

  describe("notifyUsers", () => {
    const tell = async (key: string) => {
      const { notifyUsers } = await import("./notify-users");
      await notifyUsers(
        db,
        "ATTENDANCE_MISSED",
        key,
        ["ann", "bob", "disabled"].map((name) => ({
          userId: ids[name]!,
          title: "Hello",
          body: name,
          url: "/x",
        })),
        NOON,
      );
    };

    it("sends nothing until the owner turns the event on", async () => {
      await tell("week-1");
      expect(await everyone()).toEqual([]);
    });

    it("reaches each active person once per key", async () => {
      await settings.setSending(db, "ATTENDANCE_MISSED", true);
      await Promise.all([tell("week-1"), tell("week-1")]);
      await tell("week-1");
      expect(await everyone()).toEqual(["ann", "bob"]);
      expect(await inbox("ann")).toEqual(["Hello: ann"]);
      expect(await db.notification.count({ where: duePushes() })).toBe(2);

      await tell("week-2");
      expect(await inbox("ann")).toHaveLength(2);
    });
  });

  describe("before it is released to everyone", () => {
    const announceClass = (objectId: string) => {
      announce(db, {
        type: "CLASS_CREATED",
        objectId,
        courseId,
        causedById: ids.teacher!,
      });
      return new Promise((resolve) => setTimeout(resolve, 100));
    };
    it("tells nobody by default", async () => {
      await clearSwitches();
      await announceClass((await addClass("Too early")).id);
      expect(await db.events.count({ where: waitingEvents() })).toBe(0);
      expect((await (await callerFor("ann")).getMine()).events).toEqual([]);
    });

    it("tells only the test people, and nobody else afterwards", async () => {
      await settings.setAudience(db, {
        everyone: false,
        testUserIds: [ids.ann!],
      });
      const cls = await addClass("Trial");
      await happen("CLASS_CREATED", cls.id);
      await send("CLASS_CREATED");
      const now = () => new Date(NOON.getTime() + 5 * MINUTE);
      const { delivered, senders } = phones();
      await sendDuePushes(db, { senders, now });
      expect(await everyone()).toEqual(["ann"]);
      expect(delivered.map((d) => d.token)).toEqual([`ann-${tag}`]);
      const mine = await (await callerFor("ann")).getMine();
      expect(mine.events).toHaveLength(3);
      expect(mine.phones).toBe(false);
      expect((await (await callerFor("bob")).getMine()).events).toEqual([]);

      const waiting = await addClass("Waiting");
      await happen("CLASS_CREATED", waiting.id);
      await settings.setAudience(db, { everyone: true, testUserIds: [] });
      await send("CLASS_CREATED");
      await sendDuePushes(db, { senders, now });
      expect(await everyone()).toEqual(["ann"]);
      expect(delivered).toHaveLength(1);
    });

    it("lets a super admin choose test people and ring their phones", async () => {
      const owner = await callerFor("teacher", "SUPER_ADMIN");
      const set = (...names: string[]) =>
        owner.setAudience({ everyone: false, testUsernames: names });

      await expect(set("nobody-at-all")).rejects.toThrow("NOBODY-AT-ALL");
      const { testUsers, phones: reachable } = await set(
        `Ann-${tag}`.toUpperCase(),
      );
      expect(reachable).toEqual({ ANDROID: false, IOS: false });
      expect(testUsers.map((user) => user.id)).toEqual([ids.ann]);
      expect(await owner.sendTest({ userId: ids.ann! })).toEqual([
        { platform: "ANDROID", outcome: "not-configured" },
      ]);
      await expect(owner.sendTest({ userId: ids.bob! })).rejects.toThrow(
        "test person",
      );
      await expect(
        (await callerFor("ann")).setAudience({
          everyone: true,
          testUsernames: [],
        }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });

      const { sendTestPush } = await import("../push");
      const { delivered, senders } = phones();
      const message = { title: "t", body: "b", url: "/", collapseId: "c" };
      expect(await sendTestPush(db, ids.ann!, message, senders)).toEqual([
        { platform: "ANDROID", outcome: "sent" },
      ]);
      expect(delivered).toHaveLength(1);
    });
  });

  describe("the action that caused it", () => {
    it("is not affected when recording fails", async () => {
      const broken = {
        featureFlag: {
          findMany: () => Promise.reject(new Error("no such table")),
        },
      } as unknown as Db;
      expect(() =>
        announce(broken, {
          type: "CLASS_CREATED",
          objectId: "x",
          courseId,
          causedById: "y",
        }),
      ).not.toThrow();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    it("reaches students through the real procedures", async () => {
      const { createCaller } = await import("../../root");
      const teacher = await db.user.findUniqueOrThrow({
        where: { id: ids.teacher },
        include: { organization: true, adminForCourses: true },
      });
      const api = createCaller({
        db,
        session: { user: teacher as SessionUser, session: null },
        token: null,
        source: "test",
        headers: new Headers(),
        authMethod: "session",
      } satisfies TRPCContext);

      await api.classes.createClass({
        classTitle: "Via API",
        courseId,
        videoLink: null,
        videoType: "YOUTUBE",
      });
      await api.attachments.createAttachment({
        title: "Via API",
        attachmentType: "ASSIGNMENT",
        courseId,
        maxSubmissions: 1,
        submissionMode: "HTML_CSS_JS",
      });
      const submission = await addSubmission("bob", "Graded via API");
      await api.points.addPoints({
        submissionId: submission.id,
        marks: [{ category: "STYLING", score: 0 }],
      });
      const cleared = await addSubmission("ann", "Mark taken back");
      await api.points.addPoints({
        submissionId: cleared.id,
        marks: [{ category: "OTHER", score: null }],
      });

      await eventually(async () =>
        expect(
          (await db.events.findMany({ where: waitingEvents() }))
            .map((r) => r.eventCategory)
            .sort(),
        ).toEqual(["ATTACHMENT_CREATION", "CLASS_CREATION", "SCORE_PUBLISHED"]),
      );
    });
  });
});
