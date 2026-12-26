import type { Changes } from "@/lib/planner/types";
import { storageOf } from "@/lib/planner/storage";
import { createPlannerStore } from "@/lib/planner/store";
import { memoryStorage } from "@/lib/planner/test-kit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { forgetDeleted } from "@tutly/api/lib/planner/tables";
import { db } from "@tutly/db";

import type { TestUser } from "./harness/factories";
import { DAY, NOW } from "./harness/course";
import { expectDenied, expectError } from "./harness/expect";
import { createOrganization, createUser } from "./harness/factories";
import { anonymous, as } from "./harness/session";

let student: TestUser;
let friend: TestUser;
beforeEach(async () => {
  vi.useFakeTimers({
    toFake: ["Date", "setTimeout", "clearTimeout"],
    now: NOW,
  });
  const college = await createOrganization();
  student = await createUser(college, { name: "Ananya Rao" });
  friend = await createUser(college);
});
afterEach(() => vi.useRealTimers());

const deviceOf = (user: TestUser) => {
  const area = memoryStorage();
  return createPlannerStore(
    storageOf(user.id, () => area),
    async (request) => (await as(user)).planner.sync(request),
  );
};
const later = (ms: number) => vi.setSystemTime(Date.now() + ms);

const SHEET = {
  title: "DSA sheet",
  icon: "code-xml",
  kind: "LIST" as const,
  unit: "problems",
  perDay: 2,
  items: [
    { id: "1", title: "Two sum", group: "Arrays", link: "https://a.test/1" },
    { id: "2", title: "Min stack", group: "Stacks", link: null },
  ],
};
const sheet: Changes = { trackers: [{ id: "sheet", set: SHEET }] };
const tick = (item: string): Changes => ({
  entries: [
    {
      id: `sheet:${item}`,
      set: { trackerId: "sheet", itemId: item, day: "2026-12-16", amount: 1 },
    },
  ],
});
const minutes = (id: string, amount: number): Changes => ({
  entries: [{ id, set: { trackerId: "guitar", day: "2026-12-16", amount } }],
});

describe("trackers on several devices", () => {
  it("come with their list and what was done", async () => {
    const [phone, laptop] = [deviceOf(student), deviceOf(student)];
    phone.change(sheet);
    phone.change(tick("1"));
    await phone.sync();
    await laptop.sync();
    expect(laptop.getPlan()).toMatchObject({
      trackers: [{ id: "sheet", ...SHEET, finishedAt: null }],
      entries: [{ trackerId: "sheet", itemId: "1", amount: 1 }],
    });
  });

  it("lose no minutes that were added at the same time", async () => {
    const [phone, laptop] = [deviceOf(student), deviceOf(student)];
    phone.change(minutes("from-phone", 20));
    laptop.change(minutes("from-laptop", 25));
    await Promise.all([phone.sync(), laptop.sync()]);
    await phone.sync();
    const { entries } = phone.getPlan();
    expect(entries.reduce((sum, { amount }) => sum + amount, 0)).toBe(45);
  });

  it("make one tick of the same tick on two devices", async () => {
    const [phone, laptop] = [deviceOf(student), deviceOf(student)];
    phone.change(sheet);
    await phone.sync();
    await laptop.sync();
    phone.change(tick("2"));
    laptop.change(tick("2"));
    await phone.sync();
    await laptop.sync();
    expect(laptop.getPlan().entries).toHaveLength(1);

    later(1000);
    laptop.change({
      entries: [{ id: "sheet:2", set: { deletedAt: new Date() } }],
    });
    await laptop.sync();
    await phone.sync();
    expect(phone.getPlan().entries).toEqual([]);
  });

  it("are not brought back by a late edit once they are forgotten", async () => {
    const [phone, laptop] = [deviceOf(student), deviceOf(student)];
    phone.change(sheet);
    phone.change(tick("1"));
    await phone.sync();
    await laptop.sync();
    later(1000);
    phone.change({
      trackers: [{ id: "sheet", set: { deletedAt: new Date() } }],
      entries: [{ id: "sheet:1", set: { deletedAt: new Date() } }],
    });
    await phone.sync();
    later(1000);
    phone.change({ todos: [{ id: "a", set: { title: "Something else" } }] });
    await phone.sync();
    later(61 * DAY);
    // The latest row of each table stays until there is a newer one.
    phone.change({
      trackers: [{ id: "new", set: { title: "New" } }],
      ...minutes("new", 5),
    });
    await phone.sync();
    expect(await forgetDeleted(db, new Date())).toBe(2);

    laptop.change({ trackers: [{ id: "sheet", set: { perDay: 3 } }] });
    laptop.change({ entries: [{ id: "sheet:1", set: { note: "Late" } }] });
    await laptop.sync();
    expect(laptop.getPlan()).toMatchObject({
      unsent: 0,
      trackers: [{ id: "new" }],
    });
  });

  it("refuse a link that is no web address", async () => {
    const { planner } = await as(student);
    const items = [{ ...SHEET.items[0]!, link: "javascript:alert(1)" }];
    await expectError(
      planner.sync({
        cursor: null,
        sentAt: Date.now(),
        trackers: [{ id: "sheet", set: { ...SHEET, items }, at: {} }],
      }),
      "BAD_REQUEST",
    );
  });
});

describe("a tracker behind a link", () => {
  beforeEach(async () => {
    const phone = deviceOf(student);
    phone.change(sheet);
    phone.change(tick("1"));
    await phone.sync();
  });
  const share = async (user = student) =>
    (await as(user)).planner.share({ id: "sheet" });
  const visit = async (key: string) =>
    (await anonymous()).planner.shared({ key });

  it("shows the list and a first name, and nothing that was done", async () => {
    const { key } = await share();
    expect(key).toMatch(/^dsa-sheet-[2-9a-z]{7}$/);
    // Exactly these fields.
    expect(await visit(key)).toEqual({ ...SHEET, sharedBy: "Ananya" });
    expect(await share()).toEqual({ key });
  });

  it("shows only initials of somebody under 18", async () => {
    const { key } = await share();
    const born = (year: number) =>
      db.profile.upsert({
        where: { userId: student.id },
        create: { userId: student.id, dateOfBirth: new Date(`${year}-01-01`) },
        update: { dateOfBirth: new Date(`${year}-01-01`) },
      });
    const { name } = await db.user.findUniqueOrThrow({
      where: { id: student.id },
    });
    await born(new Date().getFullYear() - 14);
    const { sharedBy } = await visit(key);
    expect(sharedBy).toMatch(/^A\.( [A-Z]\.)?$/);
    expect(name).not.toContain(sharedBy);
    await born(new Date().getFullYear() - 20);
    expect(await visit(key)).toMatchObject({ sharedBy: "Ananya" });
  });

  it("ends when it is switched off, deleted, or its owner is gone", async () => {
    const { planner } = await as(student);
    const { key } = await share();
    await planner.stopSharing({ id: "sheet" });
    await expectDenied(visit(key));
    const next = await share();
    expect(next.key).not.toBe(key);

    await db.user.update({
      where: { id: student.id },
      data: { disabledAt: new Date() },
    });
    await expectDenied(visit(next.key));
    await db.user.update({
      where: { id: student.id },
      data: { disabledAt: null },
    });

    const phone = deviceOf(student);
    phone.change({
      trackers: [{ id: "sheet", set: { deletedAt: new Date() } }],
    });
    await phone.sync();
    await expectDenied(visit(next.key));
    await expectDenied(share());
  });

  it("can only be shared by its owner", async () => {
    await expectDenied(share(friend));
    await expectDenied((await anonymous()).planner.share({ id: "sheet" }));
  });

  it("stays shared while the owner goes on", async () => {
    const { key } = await share();
    const phone = deviceOf(student);
    phone.change({ trackers: [{ id: "sheet", set: { perDay: 3 } }] });
    phone.change(tick("2"));
    await phone.sync();
    expect(await visit(key)).toMatchObject({ perDay: 3, sharedBy: "Ananya" });
  });
});
