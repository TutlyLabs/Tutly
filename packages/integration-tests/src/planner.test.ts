import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createCaller, createTRPCContext } from "@tutly/api";
import { forgetDeleted } from "@tutly/api/lib/planner/tables";
import { enrichSession } from "@tutly/auth/enrich-session";
import { db } from "@tutly/db";

import type { TestUser } from "./harness/factories";
import {
  addClass,
  addLive,
  ago,
  attend,
  createRoom,
  DAY,
  inFuture,
  joined,
  MINUTE,
  NOW,
} from "./harness/course";
import { expectDenied, expectError } from "./harness/expect";
import {
  createAssignment,
  createCourse,
  createSubmission,
  createUser,
  enroll,
} from "./harness/factories";
import { as } from "./harness/session";

type Room = Awaited<ReturnType<typeof createRoom>>;
type Request = Parameters<Awaited<ReturnType<typeof as>>["planner"]["sync"]>[0];
type Change = NonNullable<Request["todos"]>[number];

let room: Room;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  room = await createRoom();
});
afterEach(() => vi.useRealTimers());

/** A phone or a browser tab, with its own clock and its own last answer. */
function deviceOf(user: TestUser, clockOffset = 0) {
  let cursor: string | null = null;
  const clock = () => Date.now() + clockOffset;
  return {
    change: <Set extends object>(id: string, set: Set) => ({
      id,
      set,
      at: Object.fromEntries(Object.keys(set).map((key) => [key, clock()])),
    }),
    async sync(...todos: Change[]) {
      return this.syncAll({ todos });
    },
    async syncAll(changes: Omit<Request, "cursor" | "sentAt">) {
      const { planner } = await as(user);
      const answer = await planner.sync({
        cursor,
        sentAt: clock(),
        ...changes,
      });
      cursor = answer.cursor;
      return answer;
    },
  };
}

const later = (ms: number) => vi.setSystemTime(Date.now() + ms);

describe("todos on several devices", () => {
  it("arrive on the others, and only once", async () => {
    const [phone, laptop] = [deviceOf(room.student), deviceOf(room.student)];
    await laptop.sync();
    const first = await phone.sync(
      phone.change("a", {
        title: "DBMS record",
        day: "2026-12-18",
        time: "17:00",
        due: "2026-12-21T10:00",
        repeat: { every: "week", step: 1, weekdays: [5] },
      }),
      phone.change("b", { title: "Experiment 6", parentId: "a" }),
    );
    expect(first.todos).toHaveLength(2);

    const answer = await laptop.sync();
    expect(answer.isAll).toBe(false);
    expect(answer.todos).toMatchObject([
      {
        id: "a",
        title: "DBMS record",
        day: "2026-12-18",
        time: "17:00",
        due: "2026-12-21T10:00",
        repeat: { every: "week", step: 1, weekdays: [5] },
        doneAt: null,
      },
      { id: "b", parentId: "a" },
    ]);
    expect((await laptop.sync()).todos).toEqual([]);
  });

  it("keep both changes of one todo, and the later one of a field", async () => {
    const [phone, laptop] = [deviceOf(room.student), deviceOf(room.student)];
    await phone.sync(phone.change("a", { title: "Record" }));
    await laptop.sync();
    later(MINUTE);
    const offline = [
      phone.change("a", { title: "From the phone", doneAt: new Date() }),
    ];
    later(MINUTE);
    await laptop.sync(laptop.change("a", { title: "From the laptop" }));
    later(DAY);
    expect((await phone.sync(...offline)).todos).toMatchObject([
      { title: "From the laptop", doneAt: ago(-MINUTE) },
    ]);
  });

  it("do not depend on the clock of a phone", async () => {
    const hour = 60 * MINUTE;
    const [slow, fast] = [
      deviceOf(room.student, -3 * hour),
      deviceOf(room.student, 5 * hour),
    ];
    await fast.sync(fast.change("a", { title: "First" }));
    later(MINUTE);
    const { todos } = await slow.sync(
      slow.change("a", {
        title: "Second",
        doneAt: new Date(Date.now() - 3 * hour),
      }),
    );
    expect(todos).toMatchObject([
      { title: "Second", doneAt: new Date(Date.now()) },
    ]);
  });

  it("can be sent twice when the answer was lost", async () => {
    const phone = deviceOf(room.student);
    const change = phone.change("a", { title: "Once" });
    await phone.sync(change);
    await deviceOf(room.student).sync(change);
    expect(await db.todo.count({ where: { userId: room.student.id } })).toBe(1);
  });

  it("survive two devices that send at the same moment", async () => {
    const devices = Array.from({ length: 6 }, () => deviceOf(room.student));
    // A device can only change what it has heard of.
    const [first] = devices;
    await first!.sync(first!.change("shared", { title: "Shared" }));
    later(MINUTE);
    await Promise.all(
      devices.map((device, index) =>
        device.sync(
          device.change(`own-${index}`, { title: `Todo ${index}` }),
          device.change("shared", index % 2 ? { title: "x" } : { note: "x" }),
        ),
      ),
    );
    const { todos } = await deviceOf(room.student).sync();
    expect(todos).toHaveLength(7);
    expect(todos.find(({ id }) => id === "shared")).toMatchObject({
      title: "x",
      note: "x",
    });
  });

  it("stay deleted, can come back, and are forgotten in the end", async () => {
    const [phone, laptop] = [deviceOf(room.student), deviceOf(room.student)];
    await phone.sync(
      phone.change("a", { title: "Gone" }),
      phone.change("b", { title: "Back" }),
    );
    await laptop.sync();
    later(MINUTE);
    await phone.sync(
      phone.change("a", { deletedAt: new Date() }),
      phone.change("b", { deletedAt: new Date() }),
    );
    later(MINUTE);
    await phone.sync(phone.change("b", { deletedAt: null }));
    expect((await laptop.sync()).todos).toMatchObject([
      { id: "a", deletedAt: ago(-MINUTE) },
      { id: "b", deletedAt: null },
    ]);

    later(61 * DAY);
    expect(await forgetDeleted(db, new Date())).toBe(1);
    const answer = await laptop.sync();
    expect(answer.isAll).toBe(true);
    expect(answer.todos.map(({ id }) => id)).toEqual(["b"]);
  });

  it("give a new device what is open and what was done lately", async () => {
    const phone = deviceOf(room.student);
    const done = (days: number) => ({ title: "x", doneAt: ago(days * DAY) });
    await phone.sync(
      phone.change("open", { title: "x" }),
      phone.change("step", { ...done(90), parentId: "open" }),
      phone.change("lately", done(10)),
      phone.change("old", done(90)),
      phone.change("old-step", { title: "x", parentId: "old" }),
    );
    const { isAll, todos } = await deviceOf(room.student).sync();
    expect(isAll).toBe(true);
    expect(todos.map(({ id }) => id).sort()).toEqual([
      "lately",
      "open",
      "step",
    ]);
  });

  it("refuse what is not a day, a time or a deadline", async () => {
    const phone = deviceOf(room.student);
    for (const set of [
      { day: "2026-02-30" },
      { time: "25:00" },
      { due: "2026-12-26T9:00" },
      { due: "2026-13-26" },
      { title: "x".repeat(501) },
    ])
      await expectError(phone.sync(phone.change("a", set)), "BAD_REQUEST");
  });
});

describe("the owner of a plan", () => {
  it("is the only one who reaches it, whatever the id", async () => {
    const mine = deviceOf(room.student);
    await mine.sync(mine.change("same-id", { title: "Mine" }));
    for (const user of [room.classmate, room.mentor, room.instructor]) {
      const theirs = deviceOf(user);
      expect((await theirs.sync()).todos).toEqual([]);
      await theirs.sync(theirs.change("same-id", { title: "Theirs" }));
    }
    expect((await deviceOf(room.student).sync()).todos).toMatchObject([
      { title: "Mine" },
    ]);
  });

  it("is not somebody signed in as them, and not a key", async () => {
    const { user, session } = await enrichSession({
      db,
      user: { id: room.student.id } as Parameters<
        typeof enrichSession
      >[0]["user"],
      session: {
        id: "s",
        token: "t",
        userId: room.student.id,
        createdAt: NOW,
        updatedAt: NOW,
        expiresAt: inFuture(DAY),
      },
      touchLastSeen: false,
    });
    const callAs = async (
      more: object,
      authMethod: "session" | "api-key" | "oauth" = "session",
    ) =>
      createCaller(
        await createTRPCContext({
          headers: new Headers(),
          session: { user, session: { ...session!, ...more } },
          authMethod,
        }),
      );
    const nothing = { cursor: null, sentAt: NOW.getTime() };
    const owner = await callAs({ impersonatedBy: null });
    await owner.planner.sync(nothing);
    for (const caller of [
      await callAs({ impersonatedBy: room.instructor.id }),
      await callAs({}, "api-key"),
      await callAs({}, "oauth"),
    ]) {
      await expectDenied(caller.planner.sync(nothing));
      await expectDenied(caller.planner.courseWork());
    }
  });

  it("takes it along when the account is deleted", async () => {
    const user = await createUser(room.organization);
    const phone = deviceOf(user);
    await phone.sync(phone.change("a", { title: "x" }));
    await db.user.delete({ where: { id: user.id } });
    expect(await db.todo.count({ where: { userId: user.id } })).toBe(0);
  });
});

describe("course work", () => {
  const workOf = async (user: TestUser) =>
    (await as(user)).planner.courseWork();
  const titles = async (user: TestUser) =>
    (await workOf(user)).items.map(({ title }) => title);
  const add = (days: number, title: string) =>
    addClass(room.course, ago(days * DAY), { title });
  const open = (cls: { videoId: string }, days: number, openSec = 60) =>
    db.$executeRaw`
      insert into "VideoProgress" (id, "userId", "videoId", "positionSec",
        "openSec", "createdAt", "updatedAt")
      values (gen_random_uuid()::text, ${room.student.id}, ${cls.videoId}, 0,
        ${openSec}, ${ago(days * DAY)}, ${ago(days * DAY)})`;
  const give = (
    cls: { id: string; courseId: string | null },
    title: string,
    dueDate: Date | null = null,
  ) => createAssignment(cls, { title, dueDate });

  it("is the newest class and the newest work, never a pile", async () => {
    await attend(room.student, await add(3, "Seen"));
    const classes = [];
    for (const days of [9, 8, 5, 2])
      classes.push(await add(days, `${days} days ago`));
    for (const cls of classes) await give(cls, `Work, ${cls.title}`);

    const { items, isNew, isBack, mentor } = await workOf(room.student);
    expect(items.filter(({ doneAt }) => !doneAt)).toMatchObject([
      {
        kind: "WATCH",
        title: "2 days ago",
        classNumber: 5,
        isNew: true,
        course: { id: room.course.id },
      },
      { kind: "ASSIGNMENT", title: "Work, 2 days ago", classNumber: 5 },
      { kind: "ASSIGNMENT", title: "Work, 5 days ago", classNumber: 3 },
    ]);
    expect(isNew).toBe(false);
    expect(isBack).toBe(false);
    expect(mentor?.id).toBe(room.mentor.id);
  });

  it("begins with the first class for somebody new", async () => {
    await add(9, "First");
    await add(2, "Newest");
    expect(await workOf(room.student)).toMatchObject({
      isNew: true,
      isBack: false,
      items: [{ title: "First" }],
    });
  });

  it("goes on where somebody stopped who was away", async () => {
    await attend(room.student, await add(30, "Seen"));
    await add(20, "Next");
    await add(1, "Newest");
    const { items, isBack } = await workOf(room.student);
    expect(isBack).toBe(true);
    const open = items.filter(({ doneAt }) => !doneAt);
    expect(open.map(({ title }) => title)).toEqual(["Next"]);
  });

  it("keeps an opened class for some days, then offers the newest", async () => {
    await attend(room.student, await add(3, "Seen"));
    const cls = await add(2, "Opened");
    await add(1, "Newest");
    await open(cls, 1);
    expect((await workOf(room.student)).items).toMatchObject([
      { title: "Seen" },
      { title: "Opened", hasStarted: true, isNew: false, doneAt: null },
    ]);
    later(4 * DAY);
    expect(await titles(room.student)).toEqual(["Seen", "Newest"]);
  });

  it("ticks itself", async () => {
    const watched = await add(2, "Watched");
    await open(watched, 0, 700);
    const work = await give(watched, "Handed in");
    await createSubmission(room.enrollment, work);
    const { items } = await workOf(room.student);
    expect(items).toMatchObject([
      { title: "Watched", doneAt: NOW },
      { title: "Handed in", doneAt: NOW },
    ]);
    expect((await workOf(room.classmate)).items).toMatchObject([
      { title: "Watched", doneAt: null },
      { title: "Handed in", doneAt: null },
    ]);
  });

  it("shows work with a date, and stops two weeks after it", async () => {
    const cls = await add(40, "Class");
    await attend(room.student, cls);
    await give(cls, "Whole day", new Date("2026-12-21T23:59:59+05:30"));
    await give(cls, "With a time", new Date("2026-12-21T10:00:00+05:30"));
    await give(cls, "Late", ago(10 * DAY));
    await give(cls, "Long over", ago(20 * DAY));
    const { items } = await workOf(room.student);
    expect(items.map(({ title, due }) => [title, due]).sort()).toEqual([
      ["Late", "2026-12-06T12:00"],
      ["Whole day", "2026-12-21"],
      ["With a time", "2026-12-21T10:00"],
    ]);
  });

  it("has live classes and holidays of these weeks", async () => {
    await addLive(room.course, inFuture(2 * DAY), { title: "Live" });
    await addLive(room.course, inFuture(90 * DAY), { title: "Far away" });
    await db.holidays.create({
      data: {
        reason: "Christmas",
        startDate: new Date("2026-12-25T00:00:00+05:30"),
        endDate: new Date("2026-12-25T23:59:00+05:30"),
        organizationId: room.organization.id,
      },
    });
    const { items, holidays } = await workOf(room.student);
    expect(items).toMatchObject([
      {
        kind: "LIVE",
        title: "Live",
        heldAt: inFuture(2 * DAY),
        endsAt: inFuture(2 * DAY + 60 * MINUTE),
      },
    ]);
    expect(holidays).toContainEqual({
      name: "Christmas",
      from: "2026-12-25",
      to: "2026-12-25",
    });
  });

  it("includes an older class that the student has planned", async () => {
    await attend(room.student, await add(3, "Seen"));
    const older = await add(20, "Older");
    await add(1, "Newest");
    const phone = deviceOf(room.student);
    expect(await titles(room.student)).not.toContain("Older");
    await phone.sync(phone.change(`class:${older.id}`, { day: "2026-12-20" }));
    expect(await titles(room.student)).toContain("Older");
  });

  it("comes from the student's own running courses only", async () => {
    const other = await createCourse(room.instructor);
    await addClass(other, ago(DAY), { title: "Not mine" });
    const over = await createCourse(room.instructor, { endDate: ago(DAY) });
    await enroll(room.student, over);
    await addClass(over, ago(2 * DAY), { title: "Over" });
    expect(await workOf(room.student)).toMatchObject({ items: [] });

    const alone = await createUser(room.organization);
    expect(await workOf(alone)).toMatchObject({ items: [], mentor: null });
    await enroll(alone, other);
    await joined(alone, ago(DAY));
    expect(await titles(alone)).toEqual(["Not mine"]);
  });
});
