import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied, expectError } from "./harness/expect";
import {
  createAssignment,
  createClassroom,
  createSubmission,
  uid,
} from "./harness/factories";
import { anonymous, as } from "./harness/session";

const DAY = 24 * 60 * 60 * 1000;

let room: Classroom;
let visitor: Api;
let student: Api;

beforeAll(async () => {
  visitor = await anonymous();
});
beforeEach(async () => {
  room = await createClassroom();
  student = await as(room.student);
});

const issue = () => student.certificates.issue({ courseId: room.course.id });
const handIn = () => createSubmission(room.enrollment, room.assignment);

describe("getting a certificate", () => {
  it("needs all assignments and the end of the course", async () => {
    await createAssignment(room.cls);
    const second = await handIn();
    await expectError(issue(), "BAD_REQUEST");
    expect(await student.certificates.mine()).toMatchObject({
      certificates: [],
      open: [{ handedIn: 1, assignments: 2, waitsFor: "ASSIGNMENTS" }],
    });

    await db.attachment.deleteMany({
      where: { classId: room.cls.id, id: { not: second.attachmentId } },
    });
    const end = (endDate: Date) =>
      db.course.update({ where: { id: room.course.id }, data: { endDate } });
    await end(new Date(Date.now() + DAY));
    await expectError(issue(), "BAD_REQUEST");
    await end(new Date(Date.now() - DAY));
    expect((await issue()).number).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}$/);
    expect((await student.certificates.mine()).open).toEqual([]);

    const outsider = await as(room.outsider);
    await expectError(
      outsider.certificates.issue({ courseId: room.course.id }),
      "NOT_FOUND",
    );
    await expectDenied((await as(room.instructor)).certificates.mine());
  });

  it("writes it down once, and it stays the same", async () => {
    const work = await handIn();
    const [first, second] = await Promise.all([issue(), issue()]);
    expect(second).toEqual(first);
    expect(first).toEqual({
      number: first.number,
      studentName: room.student.name,
      courseTitle: room.course.title,
      college: room.organization.name,
      instructor: room.instructor.name,
      signer: null,
      classes: 1,
      assignments: 1,
      allMarked: false,
      finishedAt: work.submissionDate,
    });

    await db.course.update({
      where: { id: room.course.id },
      data: { title: "Another title" },
    });
    await db.user.update({
      where: { id: room.student.id },
      data: { name: "Another name" },
    });
    await createAssignment(room.cls);
    expect(await issue()).toEqual(first);
    expect(
      await visitor.certificates.check({ number: first.number }),
    ).toMatchObject({ ...first, status: "REAL" });
  });
});

describe("checking a number", () => {
  it("tells anyone what is on the paper and no more", async () => {
    await handIn();
    const { number } = await issue();
    const typed = number.toLowerCase().replace("-", " ");
    const answer = await visitor.certificates.check({ number: typed });
    expect(Object.keys(answer).sort()).toEqual([
      "allMarked",
      "assignments",
      "canTakeBack",
      "classes",
      "college",
      "collegeLogo",
      "courseTitle",
      "finishedAt",
      "handle",
      "instructor",
      "number",
      "signer",
      "status",
      "studentName",
      "takenBackAt",
    ]);
    expect(answer).toMatchObject({ handle: null, canTakeBack: false });
    for (const wrong of ["", "ZZZZ-ZZZZ", "' or 1=1"])
      expect(await visitor.certificates.check({ number: wrong })).toEqual({
        status: "UNKNOWN",
      });
  });

  it("leads to the profile only when it is open to anyone", async () => {
    await handIn();
    const { number } = await issue();
    const handle = `p-${uid().toLowerCase()}`;
    await student.profile.setHandle({ handle });
    const found = async () => {
      const answer = await visitor.certificates.check({ number });
      return "handle" in answer ? answer.handle : undefined;
    };
    expect(await found()).toBeNull();
    await student.profile.setAudience({ audience: "ANYONE", isAdult: true });
    expect(await found()).toBe(handle);
    const page = await visitor.users.getPublicProfile({ username: handle });
    expect(page).toMatchObject({
      certificates: [{ number, courseTitle: room.course.title }],
    });
    await student.profile.setHiddenSections({ sections: ["certificates"] });
    expect(
      await visitor.users.getPublicProfile({ username: handle }),
    ).toMatchObject({ certificates: [] });
  });

  it("does not name a student under 18", async () => {
    await handIn();
    const { number } = await issue();
    await db.profile.create({
      data: { userId: room.student.id, dateOfBirth: new Date("2015-05-05") },
    });
    await db.certificate.updateMany({
      where: { userId: room.student.id },
      data: { studentName: "Ananya Rao" },
    });
    const answer = await visitor.certificates.check({ number });
    expect(answer).toMatchObject({ status: "REAL", studentName: "A. R." });
  });
});

describe("taking a certificate back", () => {
  it("is for staff of the same college", async () => {
    await handIn();
    const { number } = await issue();
    const elsewhere = await createClassroom();
    const [instructor, mentor, other] = await Promise.all([
      as(room.instructor),
      as(room.mentor),
      as(elsewhere.instructor),
    ]);
    const take = (api: Api, isTakenBack = true) =>
      api.certificates.setTakenBack({ number, isTakenBack });
    for (const api of [student, mentor, other])
      await expectError(take(api), "NOT_FOUND");
    expect(await instructor.certificates.check({ number })).toMatchObject({
      canTakeBack: true,
    });

    await take(instructor);
    expect(await visitor.certificates.check({ number })).toMatchObject({
      status: "TAKEN_BACK",
      takenBackAt: expect.any(Date),
    });
    expect(
      await student.users.getPublicProfile({ username: room.student.username }),
    ).toMatchObject({ certificates: [] });
    expect((await issue()).number).toBe(number);
    expect(await visitor.certificates.check({ number })).toMatchObject({
      status: "TAKEN_BACK",
    });

    await take(instructor, false);
    expect(await visitor.certificates.check({ number })).toMatchObject({
      status: "REAL",
    });
  });
});
