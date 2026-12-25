import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied, expectError } from "./harness/expect";
import {
  createClass,
  createClassroom,
  createOrganization,
  createUser,
} from "./harness/factories";
import { as } from "./harness/session";

let room: Classroom;
let instructor: Api;
let classId: string;

beforeEach(async () => {
  room = await createClassroom();
  classId = room.cls.id;
  instructor = await as(room.instructor);
});

const at = (minute: number) =>
  new Date(Date.UTC(2026, 6, 15, 12, minute)).toISOString();
const join = (name: string, from: number, to: number) => ({
  name,
  minutes: to - from,
  from: at(from),
  to: at(to),
});
const person = (
  user: { username: string },
  ...joins: ReturnType<typeof join>[]
) => ({ username: user.username, joins });

type Report = Omit<
  Parameters<Api["attendances"]["saveReport"]>[0],
  "classId" | "presentFrom"
>;
const save = (report: Report, presentFrom = 40) =>
  instructor.attendances.saveReport({ classId, presentFrom, ...report });

const stored = async () =>
  Object.fromEntries(
    (await db.attendance.findMany({ where: { classId } })).map((row) => [
      row.username,
      [row.attended, row.attendedDuration],
    ]),
  );
const context = () =>
  instructor.attendances.uploadContext({ courseId: room.course.id });

describe("saving a meeting report", () => {
  it("keeps names that are not in the course instead of refusing the file", async () => {
    const { student, classmate, outsider } = room;
    const saved = await save({
      people: [
        person(student, join("Rohan", 0, 30), join("Rohan", 40, 60)),
        person(classmate, join("Meera", 0, 39)),
        person(outsider, join("Someone", 0, 50)),
      ],
      open: [{ name: "iPhone", joins: [join("iPhone", 5, 60)] }],
    });
    expect(saved).toEqual({
      classId,
      saved: 2,
      present: 1,
      open: [
        { name: "iPhone", minutes: 55 },
        { name: "Someone", minutes: 50 },
      ],
    });
    expect(await stored()).toEqual({
      [student.username]: [true, 50],
      [classmate.username]: [false, 39],
    });
    const { classes, presentFrom } = await context();
    expect(presentFrom).toBe(40);
    expect(classes).toMatchObject([
      {
        id: classId,
        recorded: 2,
        report: {
          by: room.instructor.username,
          presentFrom: 40,
          openNames: 2,
        },
      },
    ]);
  });

  it("asks before it touches attendance that is there", async () => {
    await save({ people: [person(room.student, join("Rohan", 0, 60))] });
    const second = { people: [person(room.classmate, join("Meera", 0, 60))] };
    await expectError(save(second), "CONFLICT");
    expect(Object.keys(await stored())).toEqual([room.student.username]);

    await save({ ...second, ifUploaded: "REPLACE" });
    expect(await stored()).toEqual({ [room.classmate.username]: [true, 60] });
  });

  it.each(["ADD", "REPLACE"] as const)(
    "changes nothing when the same report comes again (%s)",
    async (ifUploaded) => {
      const report = {
        people: [
          person(room.student, join("Rohan", 0, 30), join("Rohan 2", 20, 50)),
        ],
        open: [{ name: "iPhone", joins: [join("iPhone", 5, 60)] }],
      };
      const rows = () => db.attendance.findMany({ where: { classId } });
      const first = await save(report);
      const before = await rows();
      expect(await save({ ...report, ifUploaded })).toEqual(first);
      const unchanged = before.map((row) => ({
        ...row,
        updatedAt: expect.any(Date) as Date,
      }));
      expect(await rows()).toEqual(unchanged);
      expect(before[0]?.attendedDuration).toBe(50);
    },
  );

  it("adds a second report of the same class", async () => {
    await save({
      people: [person(room.student, join("Rohan", 0, 20))],
      open: [
        { name: "Sonu", joins: [join("Sonu", 0, 20)] },
        { name: "iPhone", joins: [join("iPhone", 0, 20)] },
      ],
    });
    const saved = await save(
      {
        ifUploaded: "ADD",
        people: [
          person(room.student, join("Rohan", 30, 55)),
          person(room.classmate, join("Sonu", 0, 20), join("Sonu", 30, 50)),
        ],
        open: [{ name: "iphone", joins: [join("iphone", 30, 40)] }],
        settled: [{ name: "Sonu", username: room.classmate.username }],
      },
      45,
    );
    expect(saved.open).toEqual([{ name: "iPhone", minutes: 30 }]);
    expect(await stored()).toEqual({
      [room.student.username]: [true, 45],
      [room.classmate.username]: [false, 40],
    });
    expect((await context()).settled).toEqual([
      { name: "Sonu", username: room.classmate.username },
    ]);
  });

  it("adds to attendance from the older upload", async () => {
    await instructor.attendances.postAttendance({
      classId,
      maxInstructionDuration: 45,
      data: [
        {
          username: room.student.username,
          Duration: 20,
          Joins: [
            {
              ActualName: "Rohan",
              JoinTime: at(0),
              LeaveTime: at(20),
              Duration: 20,
            },
          ],
        },
      ],
    });
    await save({
      ifUploaded: "ADD",
      people: [
        person(room.student, join("Rohan", 0, 20), join("Rohan", 30, 60)),
      ],
    });
    expect(await stored()).toEqual({ [room.student.username]: [true, 50] });
  });

  it("stores no email address, even when one was typed as a name", async () => {
    await save({
      people: [person(room.student, join("rohan@home.test", 0, 60))],
      open: [
        { name: "guest@home.test", joins: [join("guest@home.test", 0, 9)] },
      ],
    });
    const cls = await db.class.findUnique({
      where: { id: classId },
      select: { attendanceReport: true, Attendence: true },
    });
    expect(JSON.stringify(cls)).toContain("guest");
    expect(JSON.stringify(cls)).not.toContain("@");
  });

  it("does not count staff, and marks them for the browser", async () => {
    const { saved, open } = await save({
      people: [
        person(room.student, join("Rohan", 0, 60)),
        person(room.mentor, join("Mentor", 0, 60)),
      ],
    });
    expect([saved, open]).toEqual([1, []]);
    const { people } = await context();
    const staff = people.filter(({ isStaff }) => isStaff);
    expect(staff.map(({ username }) => username).sort()).toEqual(
      [room.instructor, room.mentor, room.otherMentor]
        .map(({ username }) => username)
        .sort(),
    );
    expect(people).toHaveLength(5);
  });

  it("forgets the report when attendance is cleared", async () => {
    await save({ people: [person(room.student, join("Rohan", 0, 60))] });
    await instructor.attendances.deleteClassAttendance({ classId });
    expect((await context()).classes).toMatchObject([
      { recorded: 0, report: null },
    ]);
  });
});

describe("correcting attendance without the files", () => {
  it("places an open name in every class that has it", async () => {
    const second = await createClass(room.course);
    const { student, classmate } = room;
    const courseId = room.course.id;
    for (const id of [classId, second.id])
      await instructor.attendances.saveReport({
        classId: id,
        presentFrom: 40,
        people: [person(student, join("Rohan", 0, 60))],
        open: [
          { name: "Sonu", joins: [join("Sonu", 0, 45)] },
          { name: "iPhone", joins: [join("iPhone", 0, 30)] },
        ],
      });
    const names = async () =>
      (await instructor.attendances.openNames({ courseId })).map((open) => [
        open.name,
        open.isShared,
        open.classes.length,
      ]);
    expect(await names()).toEqual([
      ["Sonu", false, 2],
      ["iPhone", true, 2],
    ]);

    const { username } = classmate;
    const place = { courseId, username };
    const placed = await instructor.attendances.placeName({
      ...place,
      name: "sonu",
    });
    expect(placed.classIds.sort()).toEqual([classId, second.id].sort());
    expect(await stored()).toEqual({
      [student.username]: [true, 60],
      [username]: [true, 45],
    });
    expect(await names()).toEqual([["iPhone", true, 2]]);
    expect((await context()).settled).toContainEqual({
      name: "sonu",
      username,
    });

    const iPhone = { ...place, name: "iPhone" };
    await expectError(instructor.attendances.placeName(iPhone), "BAD_REQUEST");
    await instructor.attendances.placeName({ ...iPhone, classIds: [classId] });
    expect(await names()).toEqual([["iPhone", true, 1]]);
    await instructor.attendances.placeName({ ...iPhone, username: null });
    expect(await names()).toEqual([]);
    await expectError(
      instructor.attendances.placeName({
        ...place,
        name: "x",
        username: room.outsider.username,
      }),
      "BAD_REQUEST",
    );
  });

  it("suggests who an open name may be, for staff to confirm", async () => {
    const { classmate, student, course } = room;
    await db.user.update({
      where: { id: classmate.id },
      data: { name: "Meera Joshi" },
    });
    await save({
      people: [person(student, join("Rohan", 0, 60))],
      open: ["Meera", "Stranger"].map((name) => ({
        name,
        joins: [join(name, 0, 45)],
      })),
    });
    const names = await instructor.attendances.openNames({
      courseId: course.id,
    });
    expect(
      Object.fromEntries(
        names.map(({ name, suggestion }) => [name, suggestion]),
      ),
    ).toEqual({
      Meera: {
        username: classmate.username,
        name: "Meera Joshi",
        because: "NAME",
      },
      Stranger: null,
    });
    expect(await stored()).toEqual({ [student.username]: [true, 60] });
  });

  it("changes from how many minutes on people are present", async () => {
    const setPresentFrom = (presentFrom: number) =>
      instructor.attendances.setPresentFrom({ classId, presentFrom });
    await expectError(setPresentFrom(30), "CONFLICT");
    await save({
      people: [
        person(room.student, join("Rohan", 0, 60)),
        person(room.classmate, join("Meera", 0, 35)),
      ],
    });
    expect((await setPresentFrom(30)).present).toBe(2);
    expect((await setPresentFrom(61)).present).toBe(0);
    expect((await context()).classes).toMatchObject([
      { report: { presentFrom: 61 } },
    ]);
  });

  it.each(["ADD", "REPLACE"] as const)(
    "keeps what staff decided by hand through a later report (%s)",
    async (ifUploaded) => {
      const { student, classmate } = room;
      const setAttended = (
        user: { username: string },
        attended: boolean | null,
      ) =>
        instructor.attendances.setAttended({
          classId,
          username: user.username,
          attended,
        });
      await expectError(setAttended(classmate, true), "CONFLICT");

      const report = { people: [person(student, join("Rohan", 0, 60))] };
      await save(report);
      await setAttended(classmate, true);
      await setAttended(student, false);
      const decided = {
        [student.username]: [false, 60],
        [classmate.username]: [true, null],
      };
      expect(await stored()).toEqual(decided);

      await save({ ...report, ifUploaded }, 10);
      expect(await stored()).toEqual(decided);
      const row = await db.attendance.findFirst({
        where: { classId, username: classmate.username },
      });
      expect(row?.data).toMatchObject([
        { SetBy: room.instructor.username, Attended: true },
      ]);

      await setAttended(student, null);
      await setAttended(classmate, null);
      expect(await stored()).toEqual({ [student.username]: [true, 60] });
      await expectError(setAttended(room.outsider, true), "BAD_REQUEST");
    },
  );
});

describe("who may see and save reports", () => {
  it("is staff of the course only", async () => {
    const elsewhere = await createOrganization();
    const report = {
      classId,
      presentFrom: 40,
      people: [person(room.student, join("Rohan", 0, 60))],
    };
    for (const user of [
      room.student,
      room.mentor,
      await createUser(elsewhere, { role: "INSTRUCTOR" }),
      await createUser(elsewhere, { role: "ADMIN" }),
    ]) {
      const { attendances } = await as(user);
      await expectDenied(attendances.saveReport(report));
      const courseId = room.course.id;
      const { username } = room.student;
      const cls = { classId, presentFrom: 1, username, attended: true };
      const calls = [
        attendances.uploadContext({ courseId }),
        attendances.openNames({ courseId }),
        attendances.placeName({ courseId, name: "Rohan", username }),
        attendances.setPresentFrom(cls),
        attendances.setAttended(cls),
      ];
      await Promise.all(calls.map((call) => expectDenied(call)));
    }
    expect(await stored()).toEqual({});
  });

  it("never sends the open names with a class", async () => {
    await createClass(room.course);
    const name = "Unplaced Stranger";
    await save({
      people: [person(room.student, join("Rohan", 0, 60))],
      open: [{ name, joins: [join(name, 0, 60)] }],
    });
    const courseId = room.course.id;
    for (const api of [await as(room.student), instructor]) {
      const answers = await Promise.all([
        api.classes.getClassDetails({ id: classId }),
        api.classes.getClassesByCourseId({ courseId }),
        api.courses.getEnrolledCourses(),
      ]);
      expect(JSON.stringify(answers)).not.toContain(name);
      expect(JSON.stringify(answers)).not.toContain("attendanceReport");
    }
  });
});
