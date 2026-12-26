import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import { expectDenied } from "./harness/expect";
import {
  createClassroom,
  createCourse,
  createOrganization,
  createSubmission,
  createUser,
  uid,
} from "./harness/factories";
import { as } from "./harness/session";

const RIGHTS = [
  "instructors_make_courses",
  "instructors_add_people",
  "instructors_write_notices",
] as const;

describe("what a college keeps to its admin", () => {
  const notice = () => ({
    title: "Closed on Friday",
    text: "The office is closed.",
    readers: { courseIds: [], roles: ["STUDENT" as const] },
    idempotencyKey: randomUUID(),
  });

  it("is refused to instructors, and works again afterwards", async () => {
    const room = await createClassroom();
    const [newcomer, runs] = await Promise.all([
      createUser(room.organization),
      createUser(room.organization, { role: "ADMIN" }),
    ]);
    const admin = await as(runs);
    const courseId = room.course.id;
    const { username } = newcomer;
    const setAll = async (isOn: boolean) => {
      for (const name of RIGHTS) await admin.college.setModule({ name, isOn });
    };

    await setAll(false);
    const without = await as(room.instructor);
    await expectDenied(
      without.courses.createCourse({ title: "New", isPublished: false }),
    );
    await expectDenied(without.agent.courses.upsert({ title: "New" }));
    await expectDenied(
      without.staffCourses.addPeople({ courseId, usernames: [username] }),
    );
    await expectDenied(
      without.courses.enrollStudentToCourse({ courseId, username }),
    );
    await expectDenied(without.collegeNotices.send(notice()));
    // Everything else in the own course stays.
    await without.courses.updateCourse({
      id: courseId,
      title: "Another title",
      isPublished: true,
    });
    await admin.collegeNotices.send(notice());
    await admin.courses.createCourse({ title: "New", isPublished: false });
    expect(
      await admin.staffCourses.addPeople({ courseId, usernames: [username] }),
    ).toMatchObject({ added: 1 });
    await admin.courses.unenrollStudentFromCourse({ courseId, username });

    await setAll(true);
    const again = await as(room.instructor);
    await again.courses.createCourse({ title: "New", isPublished: false });
    expect(
      await again.staffCourses.addPeople({ courseId, usernames: [username] }),
    ).toMatchObject({ added: 1 });
    await again.collegeNotices.send(notice());
  });
});

describe("who signs the certificates of a college", () => {
  const signer = "Dr. Meera Rao, Principal";

  it("stands on new ones, and those from before stay", async () => {
    const [early, late] = await Promise.all([
      createClassroom(),
      createClassroom(),
    ]);
    const issue = async ({ student, course }: typeof early) =>
      (await as(student)).certificates.issue({ courseId: course.id });
    for (const { enrollment, assignment } of [early, late])
      await createSubmission(enrollment, assignment);
    const before = await issue(early);
    expect(before.signer).toBeNull();

    for (const { organization } of [early, late]) {
      const admin = await as(await createUser(organization, { role: "ADMIN" }));
      await admin.college.update({
        name: organization.name,
        contactEmail: null,
        certificateSigner: signer,
      });
    }
    expect(await issue(early)).toEqual(before);
    expect(await issue(late)).toMatchObject({
      signer,
      instructor: late.instructor.name,
    });
  });
});

describe("the holidays of a college", () => {
  it("are the own ones and those of every college, not of a course", async () => {
    const [mine, other] = await Promise.all([
      createOrganization(),
      createOrganization(),
    ]);
    const [runs, stranger, instructor] = await Promise.all([
      createUser(mine, { role: "ADMIN" }),
      createUser(other, { role: "ADMIN" }),
      createUser(mine, { role: "INSTRUCTOR" }),
    ]);
    const course = await createCourse(instructor);
    const day = { startDate: "2026-12-25", endDate: "2026-12-25" };
    const [own, theirs, ofCourse, shared] = [uid(), uid(), uid(), uid()];
    const [admin, neighbour, teacher] = await Promise.all([
      as(runs),
      as(stranger),
      as(instructor),
    ]);
    await admin.holidays.addHoliday({ ...day, reason: own });
    await neighbour.holidays.addHoliday({ ...day, reason: theirs });
    await teacher.holidays.addHoliday({
      ...day,
      reason: ofCourse,
      courseId: course.id,
    });
    await db.holidays.create({
      data: {
        reason: shared,
        startDate: new Date("2026-12-31"),
        endDate: new Date("2026-12-31"),
      },
    });

    const names = [own, theirs, ofCourse, shared];
    const seen = (await admin.college.holidays()).filter(({ title }) =>
      names.includes(title),
    );
    expect(seen.map(({ title, canEdit }) => [title, canEdit])).toEqual([
      [own, true],
      [shared, false],
    ]);
    await expectDenied(teacher.college.holidays());
  });
});
