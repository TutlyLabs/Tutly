import type { PlannerStore } from "@/lib/planner/store";
import type { Change, SyncRequest, Todo } from "@/lib/planner/types";
import { storageOf } from "@/lib/planner/storage";
import { createPlannerStore } from "@/lib/planner/store";
import { memoryStorage } from "@/lib/planner/test-kit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@tutly/db";

import type { TestUser } from "./harness/factories";
import { NOW } from "./harness/course";
import { createOrganization, createUser } from "./harness/factories";
import { as } from "./harness/session";

/*
 * The store of the app against the real server: three devices of one student,
 * with wrong clocks and a connection that fails before or after the server has
 * done its work.
 */

const HOUR = 60 * 60_000;
const TODOS = 6;
const DAYS = ["2026-12-28", "2026-12-29", null];

/** The same numbers in every run. */
function randomFrom(seed: number) {
  let state = seed;
  return (below: number) => (state = (state * 48_271) % 2_147_483_647) % below;
}

interface Device {
  clock: number;
  isOnline: boolean;
  losesAnswers: boolean;
  store: PlannerStore;
  reopen: () => void;
}

let student: TestUser;
beforeEach(async () => {
  vi.useFakeTimers({
    toFake: ["Date", "setTimeout", "clearTimeout"],
    now: NOW,
  });
  student = await createUser(await createOrganization());
});
afterEach(() => vi.useRealTimers());

function deviceOf(clock: number): Device {
  const area = memoryStorage();
  const send = async (request: SyncRequest) => {
    if (!device.isOnline) throw new TypeError("Failed to fetch");
    const { planner } = await as(student);
    // The request came from a device whose clock is wrong.
    const late = <T extends { at: Record<string, number> }>(rows: T[] = []) =>
      rows.map((row) => ({
        ...row,
        at: Object.fromEntries(
          Object.entries(row.at).map(([name, at]) => [name, at + device.clock]),
        ),
      }));
    const answer = await planner.sync({
      cursor: request.cursor,
      sentAt: request.sentAt + device.clock,
      todos: late(request.todos),
      trackers: late(request.trackers),
      entries: late(request.entries),
    });
    if (device.losesAnswers) throw new TypeError("Connection lost");
    return answer;
  };
  const open = () =>
    createPlannerStore(
      storageOf(student.id, () => area),
      send,
    );
  const device: Device = {
    clock,
    isOnline: true,
    losesAnswers: false,
    store: open(),
    reopen: () => {
      device.store.stop();
      device.store = open();
    },
  };
  return device;
}

const planOf = ({ store }: Device) =>
  [...store.getPlan().todos]
    // A device knows the moment of adding before the server does.
    .map((todo) => ({ ...todo, createdAt: null }))
    .sort((a, b) => a.id.localeCompare(b.id));

describe("a plan on three devices", () => {
  it.each([3, 11, 42])("ends the same on all of them, run %i", async (seed) => {
    const random = randomFrom(seed);
    const devices = [0, -7 * HOUR, 26 * HOUR].map(deviceOf);
    /** Of each field the last change, whichever device made it. */
    const expected = new Map<string, Partial<Todo>>();
    let made = 0;

    for (let step = 0; step < 200; step++) {
      vi.setSystemTime(Date.now() + 1000 + random(5 * 60_000));
      const device = devices[random(3)]!;
      const known = device.store.getPlan().todos;
      const target = known[random(known.length || 1)];
      const action = random(12);
      const change = (id: string, set: Change["set"]) => {
        device.store.change({ todos: [{ id, set }] });
        expected.set(id, { ...expected.get(id), ...set });
      };
      // Few todos and few fields, so that the devices get in each other's way.
      if (!target || (action === 0 && made < TODOS)) {
        change(`todo-${++made}`, { title: `Todo ${made}`, order: made });
      } else if (action < 4) change(target.id, { title: `Title ${step}` });
      else if (action < 6) change(target.id, { note: `Note ${step}` });
      else if (action === 6) change(target.id, { day: DAYS[random(3)] });
      else if (action === 7) device.isOnline = random(3) > 0;
      else if (action === 8) device.losesAnswers = random(3) === 0;
      else if (action === 9) device.reopen();
      else await device.store.sync();
    }

    for (const device of devices) {
      Object.assign(device, { isOnline: true, losesAnswers: false });
      await device.store.sync();
    }
    for (const device of devices) await device.store.sync();

    const [first, ...others] = devices.map(planOf);
    for (const other of others) expect(other).toEqual(first);
    expect(first).toHaveLength(made);
    expect(first).toMatchObject(
      [...expected]
        .map(([id, set]) => ({ id, ...set }))
        .sort((a, b) => a.id.localeCompare(b.id)),
    );
    expect(devices.map(({ store }) => store.getPlan().unsent)).toEqual([
      0, 0, 0,
    ]);
    expect(await db.todo.count({ where: { userId: student.id } })).toBe(made);
    devices.forEach(({ store }) => store.stop());
  });

  it("sends more than one request takes", async () => {
    const device = deviceOf(0);
    device.isOnline = false;
    device.store.change({
      todos: Array.from({ length: 450 }, (_, index) => ({
        id: `todo-${index}`,
        set: { title: `Todo ${index}` },
      })),
    });
    device.isOnline = true;
    await device.store.sync();
    expect(device.store.getPlan()).toMatchObject({ unsent: 0 });
    expect(await db.todo.count({ where: { userId: student.id } })).toBe(450);
    device.store.stop();
  });
});
