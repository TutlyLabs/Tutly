import type { Task } from "@/lib/focus/timer";
import type { Changes, FocusSession } from "@/lib/planner/types";
import { settlePlan } from "@/lib/focus/settle-plan";
import { end, pause, start, timerOf } from "@/lib/focus/timer";
import { storageOf } from "@/lib/planner/storage";
import { createPlannerStore } from "@/lib/planner/store";
import { memoryStorage } from "@/lib/planner/test-kit";
import { trackedOf } from "@/lib/planner/trackers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { activeDaysOf } from "@tutly/api/lib/engagement/activity";
import { settleComeback } from "@tutly/api/lib/engagement/comeback";
import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import { NOW } from "./harness/course";
import { createClassroom } from "./harness/factories";
import { as } from "./harness/session";

const TODAY = "2026-12-16";
const MINUTE = 60_000;
const TASK: Task = { forId: "todo", title: "DBMS record", trackerId: null };

let room: Classroom;
let student: TestUser;
beforeEach(async () => {
  vi.useFakeTimers({
    toFake: ["Date", "setTimeout", "clearTimeout"],
    now: NOW,
  });
  room = await createClassroom();
  student = room.student;
});
afterEach(() => vi.useRealTimers());

const later = (ms: number) => vi.setSystemTime(Date.now() + ms);
const now = () => new Date();

function deviceOf(user: TestUser) {
  const area = memoryStorage();
  const store = createPlannerStore(
    storageOf(user.id, () => area),
    async (request) => (await as(user)).planner.sync(request),
  );
  const timer = () => timerOf(store.getPlan().sessions, now());
  return {
    ...store,
    timer,
    /** Does something and sends it. */
    async act(changes: Changes) {
      store.change(changes);
      await store.sync();
    },
  };
}
const starting = (minutes = 25, task = TASK) =>
  start(null, task, { minutes, rest: 5 }, now());

/** An open page reports each minute, as in the app. */
async function studyWithTimer(minutes: number) {
  const api = await as(student);
  await api.planner.focusOpen();
  for (let minute = 0; minute < minutes; minute += 1) {
    later(MINUTE);
    await api.planner.focusOpen();
  }
}
const focusSec = async () =>
  (await db.studyDay.findFirst({ where: { userId: student.id } }))?.focusSec;

const GUITAR = { title: "Guitar", kind: "AMOUNT", unit: "minutes" } as const;
/** Minutes of today in the tracker. */
async function practised(device: ReturnType<typeof deviceOf>) {
  await device.sync();
  const { trackers, entries } = device.getPlan();
  return trackedOf(trackers, entries)[0]?.days.get(TODAY);
}

describe("the focus timer", () => {
  it("is the same one on every device", async () => {
    const [laptop, phone] = [deviceOf(student), deviceOf(student)];
    await laptop.act(starting());
    later(10 * MINUTE);
    await phone.sync();
    expect(phone.timer()).toMatchObject({ phase: "RUNS", leftSec: 15 * 60 });

    await phone.act(pause(phone.timer()!, now()));
    later(MINUTE);
    await laptop.sync();
    expect(laptop.timer()).toMatchObject({ phase: "PAUSED", leftSec: 15 * 60 });
  });

  it("adds its minutes once, whoever notices the end", async () => {
    const devices = [deviceOf(student), deviceOf(student)] as const;
    await devices[0].act({ trackers: [{ id: "guitar", set: GUITAR }] });
    await devices[0].act(starting(25, { ...TASK, trackerId: "guitar" }));
    await devices[1].sync();
    later(26 * MINUTE);
    for (const device of devices) {
      await settlePlan(device);
      await device.sync();
    }
    for (const device of devices) expect(await practised(device)).toBe(25);
  });

  it("does not add what another device has ended earlier", async () => {
    const [laptop, phone] = [deviceOf(student), deviceOf(student)];
    await laptop.act({ trackers: [{ id: "guitar", set: GUITAR }] });
    await laptop.act(starting(25, { ...TASK, trackerId: "guitar" }));
    await phone.sync();
    later(7 * MINUTE);
    await laptop.act(end(laptop.timer()!, now()));
    await settlePlan(laptop);
    await laptop.sync();
    // The phone still believes that it ran to its end.
    later(60 * MINUTE);
    await settlePlan(phone);
    await phone.sync();
    expect(await practised(phone)).toBe(7);
    expect(await practised(laptop)).toBe(7);
  });

  it("is private", async () => {
    await deviceOf(student).act(starting());
    const other = deviceOf(room.classmate);
    await other.sync();
    expect(other.getPlan().sessions).toEqual<FocusSession[]>([]);
  });
});

describe("focus time as proof of a day", () => {
  it("counts what the server has measured", async () => {
    await deviceOf(student).act(starting());
    await studyWithTimer(9);
    expect(await focusSec()).toBe(540);
    expect(await activeDaysOf(db, student.id, TODAY)).toEqual([]);
    await studyWithTimer(1);
    expect(await activeDaysOf(db, student.id, TODAY)).toEqual([
      { day: TODAY, kinds: ["STUDY"], hasProvenStudy: false },
    ]);
  });

  it("adds nothing for reports in a row, or after a gap", async () => {
    await deviceOf(student).act(starting(60));
    const api = await as(student);
    await Promise.all(Array.from({ length: 5 }, () => api.planner.focusOpen()));
    expect(await focusSec()).toBe(0);
    later(10 * MINUTE);
    await api.planner.focusOpen();
    expect(await focusSec()).toBe(0);
  });

  it("adds nothing without a timer, or while it is paused", async () => {
    await studyWithTimer(3);
    expect(await focusSec()).toBeUndefined();
    const device = deviceOf(student);
    await device.act(starting());
    await device.act(pause(device.timer()!, now()));
    await studyWithTimer(3);
    expect(await focusSec()).toBeUndefined();
  });

  it("never leads to points, not even with a little writing", async () => {
    await db.studyDay.create({
      data: {
        userId: student.id,
        day: TODAY,
        focusSec: 3 * 60 * 60,
        writtenSec: 200,
      },
    });
    const [today] = await activeDaysOf(db, student.id, TODAY);
    expect(today).toMatchObject({ day: TODAY, hasProvenStudy: false });
    await settleComeback(db, {
      username: student.username,
      courseId: room.course.id,
      day: TODAY,
      now: now(),
    });
    expect(await db.pointEvent.count({ where: { userId: student.id } })).toBe(
      0,
    );
  });
});
