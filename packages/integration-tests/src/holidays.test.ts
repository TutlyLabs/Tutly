import { beforeAll, describe, expect, it } from "vitest";

import type { Organization } from "@tutly/db";
import { db } from "@tutly/db";

import type { TestUser } from "./harness/factories";
import {
  createCourse,
  createOrganization,
  createUser,
  enroll,
  uid,
} from "./harness/factories";
import { as } from "./harness/session";

describe("holidays", () => {
  let college: Organization;
  let staff: TestUser;
  let student: TestUser;
  let course: Awaited<ReturnType<typeof createCourse>>;
  let otherStaff: TestUser;
  let otherStudent: TestUser;
  let superAdmin: TestUser;

  beforeAll(async () => {
    college = await createOrganization();
    const other = await createOrganization();
    [staff, student, otherStaff, otherStudent, superAdmin] = await Promise.all([
      createUser(college, { role: "INSTRUCTOR" }),
      createUser(college),
      createUser(other, { role: "INSTRUCTOR" }),
      createUser(other),
      createUser(null, { role: "SUPER_ADMIN" }),
    ]);
    course = await createCourse(staff);
    await enroll(student, course);
  });

  const day = { startDate: "2026-12-25", endDate: "2026-12-26" };
  const add = async (user: TestUser, extra: { courseId?: string } = {}) =>
    (await as(user)).holidays.addHoliday({
      reason: `Holiday ${uid()}`,
      ...day,
      ...extra,
    });
  const seenBy = async (user: TestUser) => {
    const { holidays, events } = await (
      await as(user)
    ).schedule.getScheduleData();
    const inCalendar = events.filter((event) => event.type === "Holiday");
    expect(inCalendar).toHaveLength(holidays.length);
    return holidays.map((holiday) => holiday.id);
  };

  it("belong to the college that adds them", async () => {
    const holiday = await add(staff);
    expect(holiday).toMatchObject({
      organizationId: college.id,
      courseId: null,
    });
    expect(await seenBy(student)).toContain(holiday.id);
    expect(await seenBy(staff)).toContain(holiday.id);
    expect(await seenBy(otherStudent)).not.toContain(holiday.id);
    expect(await seenBy(otherStaff)).not.toContain(holiday.id);
  });

  it("can belong to one course", async () => {
    const holiday = await add(staff, { courseId: course.id });
    const classmate = await createUser(college);
    expect(holiday).toMatchObject({ courseId: course.id });
    expect(await seenBy(student)).toContain(holiday.id);
    expect(await seenBy(staff)).toContain(holiday.id);
    expect(await seenBy(classmate)).not.toContain(holiday.id);
    await expect(
      add(otherStaff, { courseId: course.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("are changed only by their own college", async () => {
    const holiday = await add(staff);
    const change = { id: holiday.id, reason: "Changed", ...day };
    const stranger = (await as(otherStaff)).holidays;
    await expect(stranger.editHolidays(change)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(
      stranger.deleteHoliday({ id: holiday.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    const own = (await as(staff)).holidays;
    expect(await own.editHolidays(change)).toMatchObject({
      reason: "Changed",
      organizationId: college.id,
    });
    await own.deleteHoliday({ id: holiday.id });
    expect(await seenBy(staff)).not.toContain(holiday.id);
  });

  it("without a college reach everyone and are kept by a super admin", async () => {
    const shared = await db.holidays.create({
      data: {
        reason: "Republic Day",
        startDate: new Date(day.startDate),
        endDate: new Date(day.endDate),
      },
    });
    for (const user of [student, otherStudent, staff])
      expect(await seenBy(user)).toContain(shared.id);
    await expect(
      (await as(staff)).holidays.deleteHoliday({ id: shared.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    const admin = (await as(superAdmin)).holidays;
    await admin.deleteHoliday({ id: shared.id });
    expect((await add(superAdmin)).organizationId).toBeNull();
  });

  it("cannot be added by students or by staff without a college", async () => {
    await expect(add(student)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const alone = await createUser(null, { role: "INSTRUCTOR" });
    await expect(add(alone)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
