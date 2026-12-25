import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied, expectError, expectHandled } from "./harness/expect";
import {
  createClass,
  createClassroom,
  createCourse,
  createSubmission,
  uid,
} from "./harness/factories";
import { as } from "./harness/session";

let room: Classroom;
let instructor: Api;

beforeEach(async () => {
  room = await createClassroom();
  instructor = await as(room.instructor);
});

const findClass = (id: string) =>
  db.class.findUnique({
    where: { id },
    include: { video: true, Folder: true },
  });

describe("classes", () => {
  const recorded = {
    videoLink: "https://www.youtube.com/watch?v=one",
    videoType: "YOUTUBE",
  } as const;

  it("are created with their video and a new folder", async () => {
    const { id } = await instructor.classes.createClass({
      ...recorded,
      courseId: room.course.id,
      classTitle: "Introduction",
      folderName: "Week 1",
    });
    expect(await findClass(id)).toMatchObject({
      title: "Introduction",
      courseId: room.course.id,
      classType: "RECORDED",
      video: recorded,
      Folder: { title: "Week 1" },
    });

    const listed = await (
      await as(room.student)
    ).classes.getClassesByCourseId({ courseId: room.course.id });
    expect(listed.map((cls) => cls.id)).toContain(id);
  });

  it("keep the meeting details of a live class", async () => {
    const live = {
      classType: "LIVE",
      liveProvider: "GOOGLE_MEET",
      meetingUrl: "https://meet.example.test/abc",
    } as const;
    const { id } = await instructor.classes.createClass({
      ...recorded,
      ...live,
      courseId: room.course.id,
      classTitle: "Live session",
      startTime: "2030-01-31T10:00:00.000Z",
      endTime: "2030-01-31T11:00:00.000Z",
    });
    expect(await findClass(id)).toMatchObject({
      ...live,
      startTime: new Date("2030-01-31T10:00:00.000Z"),
      endTime: new Date("2030-01-31T11:00:00.000Z"),
    });
  });

  describe("held live", () => {
    const planned = {
      classTitle: "Live session",
      classType: "LIVE",
      liveProvider: "GOOGLE_MEET",
      meetingUrl: "https://meet.example.test/abc",
      startTime: "2030-01-31T10:00:00.000Z",
      endTime: "2030-01-31T11:00:00.000Z",
      createdAt: "2030-01-31",
    } as const;
    const recording = {
      videoLink: "https://drive.example.test/recording",
      videoType: "DRIVE",
    } as const;

    let id: string;
    let student: Api;

    beforeEach(async () => {
      student = await as(room.student);
      const cls = await instructor.classes.createClass({
        ...planned,
        courseId: room.course.id,
        videoLink: null,
        videoType: "DRIVE",
      });
      id = cls.id;
    });

    const save = (
      video: typeof recording | { videoLink: string; videoType: "ZOOM" },
    ) =>
      instructor.classes.updateClass({
        ...planned,
        ...video,
        classId: id,
        courseId: room.course.id,
      });

    const seen = {
      title: planned.classTitle,
      classType: "LIVE",
      meetingUrl: planned.meetingUrl,
      startTime: new Date(planned.startTime),
      endTime: new Date(planned.endTime),
    };

    it("show students the meeting first and the recording later", async () => {
      expect(await student.classes.getClassDetails({ id })).toMatchObject({
        ...seen,
        video: { videoLink: null },
      });
      await save(recording);
      expect(await student.classes.getClassDetails({ id })).toMatchObject({
        ...seen,
        video: recording,
      });
    });

    it("keep their recording when the meeting link is saved again", async () => {
      await save(recording);
      await save({ videoLink: planned.meetingUrl, videoType: "ZOOM" });
      expect(await findClass(id)).toMatchObject({ ...seen, video: recording });
    });

    const inCalendar = async () => {
      const { events } = await student.schedule.getScheduleData();
      return events.filter(({ name }) => name === planned.classTitle);
    };

    it("are in the calendar on the day they are held", async () => {
      const [event, ...others] = await inCalendar();
      expect(others).toEqual([]);
      expect(event?.startDate.toISOString()).toContain("2030-01-31");
    });

    it("are in the calendar at the time they start", async () => {
      const [event] = await inCalendar();
      expect(event?.startDate).toEqual(seen.startTime);
    });
  });

  it("stay at their time when the form of an installed app is saved again", async () => {
    const live = {
      courseId: room.course.id,
      classTitle: "Evening session",
      classType: "LIVE",
      liveProvider: "GOOGLE_MEET",
      meetingUrl: "https://meet.example.test/abc",
      videoLink: null,
      videoType: "ZOOM",
    } as const;
    const { id } = await instructor.classes.createClass({
      ...live,
      startTime: "2030-01-31T18:00",
      endTime: "2030-01-31T19:00",
    });
    const stored = {
      startTime: new Date("2030-01-31T18:00:00+05:30"),
      endTime: new Date("2030-01-31T19:00:00+05:30"),
    };
    expect(await findClass(id)).toMatchObject(stored);

    /** What the form shows to someone in India, and sends back. */
    const onTheClock = (at: Date | null) =>
      new Date(at!.getTime() + 330 * 60_000).toISOString().slice(0, 16);
    for (let edit = 0; edit < 2; edit += 1) {
      const cls = await findClass(id);
      await instructor.classes.updateClass({
        ...live,
        classId: id,
        startTime: onTheClock(cls!.startTime),
        endTime: onTheClock(cls!.endTime),
      });
    }
    expect(await findClass(id)).toMatchObject(stored);
  });

  it("need a title", async () => {
    await expectError(
      instructor.classes.createClass({
        ...recorded,
        courseId: room.course.id,
        classTitle: "   ",
      }),
      "BAD_REQUEST",
    );
  });

  it("are updated in place", async () => {
    await instructor.classes.updateClass({
      classId: room.cls.id,
      courseId: room.course.id,
      classTitle: "Renamed",
      videoLink: "https://drive.example.test/two",
      videoType: "DRIVE",
    });
    expect(await findClass(room.cls.id)).toMatchObject({
      title: "Renamed",
      video: {
        id: room.cls.videoId,
        videoLink: "https://drive.example.test/two",
        videoType: "DRIVE",
      },
    });
  });

  describe("renamed together", () => {
    const titles = async (...ids: string[]) =>
      Promise.all(ids.map(async (id) => (await findClass(id))?.title));

    it("get their new names and keep everything else", async () => {
      const second = await createClass(room.course);
      const untouched = await createClass(room.course);
      const before = await findClass(second.id);

      await instructor.classes.renameClasses({
        courseId: room.course.id,
        names: [
          { classId: room.cls.id, title: "  Fetching data " },
          { classId: second.id, title: "Hooks" },
        ],
      });

      expect(await titles(room.cls.id, second.id, untouched.id)).toEqual([
        "Fetching data",
        "Hooks",
        untouched.title,
      ]);
      expect(await findClass(second.id)).toEqual({
        ...before,
        title: "Hooks",
        updatedAt: expect.any(Date) as Date,
      });
    });

    it("all keep their names when one is in another course", async () => {
      const elsewhere = await createClass(await createCourse(room.instructor));
      await expectError(
        instructor.classes.renameClasses({
          courseId: room.course.id,
          names: [
            { classId: room.cls.id, title: "Hooks" },
            { classId: elsewhere.id, title: "Hooks" },
          ],
        }),
        "NOT_FOUND",
      );
      expect(await titles(room.cls.id, elsewhere.id)).toEqual([
        room.cls.title,
        elsewhere.title,
      ]);
    });

    it.each([
      ["an empty name", (id: string) => [{ classId: id, title: "  " }]],
      [
        "two names for one class",
        (id: string) => [
          { classId: id, title: "One" },
          { classId: id, title: "Two" },
        ],
      ],
    ])("refuse %s", async (_label, names) => {
      await expectError(
        instructor.classes.renameClasses({
          courseId: room.course.id,
          names: names(room.cls.id),
        }),
        "BAD_REQUEST",
      );
    });

    it("can be named only by those who manage the course", async () => {
      const elsewhere = await createClassroom();
      for (const user of [room.student, room.mentor, elsewhere.instructor]) {
        const api = await as(user);
        await expectDenied(
          api.classes.renameClasses({
            courseId: room.course.id,
            names: [{ classId: room.cls.id, title: "Mine" }],
          }),
        );
      }
      expect(await titles(room.cls.id)).toEqual([room.cls.title]);
    });
  });

  it("are deleted when nothing was recorded against them", async () => {
    const cls = await createClass(room.course);
    await instructor.classes.deleteClass({ classId: cls.id });
    expect(await findClass(cls.id)).toBeNull();
  });

  it.each([
    [
      "in the app",
      (classId: string) => instructor.classes.deleteClass({ classId }),
    ],
    [
      "by an agent",
      (classId: string) => instructor.agent.classes.delete({ classId }),
    ],
  ])(
    "are deleted %s with their attendance, keeping student work",
    async (_label, remove) => {
      const other = await createClass(room.course);
      const submission = await createSubmission(
        room.enrollment,
        room.assignment,
      );
      await db.attendance.createMany({
        data: [room.cls.id, other.id].map((classId) => ({
          classId,
          username: room.student.username,
        })),
      });

      await remove(room.cls.id);

      expect(await findClass(room.cls.id)).toBeNull();
      expect(
        await db.attendance.findMany({
          where: { username: room.student.username },
        }),
      ).toMatchObject([{ classId: other.id }]);
      expect(
        await db.submission.findUnique({
          where: { id: submission.id },
          include: { assignment: true },
        }),
      ).toMatchObject({
        assignment: { id: room.assignment.id, courseId: room.course.id },
      });
    },
  );
});

describe("attendance", () => {
  const upload = (rows: { username: string; Duration: number }[]) =>
    instructor.attendances.postAttendance({
      classId: room.cls.id,
      maxInstructionDuration: 45,
      data: rows,
    });

  const stored = async () =>
    Object.fromEntries(
      (await db.attendance.findMany({ where: { classId: room.cls.id } })).map(
        (row) => [row.username, [row.attended, row.attendedDuration]],
      ),
    );

  it("marks students present from the minimum duration up", async () => {
    await upload([
      { username: room.student.username, Duration: 45 },
      { username: room.classmate.username, Duration: 44 },
    ]);
    expect(await stored()).toEqual({
      [room.student.username]: [true, 45],
      [room.classmate.username]: [false, 44],
    });
  });

  it("handles a second upload for the same class", async () => {
    const rows = [{ username: room.student.username, Duration: 60 }];
    await upload(rows);
    await expectHandled(upload(rows));
  });

  it("stores nothing when a row is not enrolled in the course", async () => {
    await expectError(
      upload([
        { username: room.student.username, Duration: 60 },
        { username: room.outsider.username, Duration: 60 },
      ]),
      "BAD_REQUEST",
    );
    expect(await stored()).toEqual({});
  });

  it("is stored once an unknown student in the file is corrected", async () => {
    const file = (second: string) => [
      { username: room.student.username, Duration: 60 },
      { username: second, Duration: 50 },
    ];
    await expectError(upload(file(`UNKNOWN_${uid()}`)), "BAD_REQUEST");
    expect(await stored()).toEqual({});

    await upload(file(room.classmate.username));
    expect(await stored()).toEqual({
      [room.student.username]: [true, 60],
      [room.classmate.username]: [true, 50],
    });
  });

  it("can be reassigned to another enrolled student", async () => {
    await upload([{ username: room.student.username, Duration: 60 }]);
    const { id } = await db.attendance.findFirstOrThrow({
      where: { classId: room.cls.id },
    });

    await expectError(
      instructor.attendances.updateAttendanceRecord({
        id,
        username: room.outsider.username,
      }),
      "BAD_REQUEST",
    );
    await instructor.attendances.updateAttendanceRecord({
      id,
      username: room.classmate.username,
    });
    expect(await stored()).toEqual({ [room.classmate.username]: [true, 60] });
  });

  it("is deleted one record at a time or for the whole class", async () => {
    await upload([
      { username: room.student.username, Duration: 60 },
      { username: room.classmate.username, Duration: 60 },
    ]);
    const { id } = await db.attendance.findFirstOrThrow({
      where: { username: room.student.username },
    });

    await instructor.attendances.deleteAttendanceRecord({ id });
    expect(await stored()).toEqual({ [room.classmate.username]: [true, 60] });

    await instructor.attendances.deleteClassAttendance({
      classId: room.cls.id,
    });
    expect(await stored()).toEqual({});
  });

  it("is summarised for staff, and per mentee for a mentor", async () => {
    await upload([
      { username: room.student.username, Duration: 60 },
      { username: room.classmate.username, Duration: 10 },
    ]);
    const summary = async (api: Api) => {
      const view = await api.attendances.viewAttendanceByClassId({
        classId: room.cls.id,
      });
      return {
        present: view.present,
        enrolled: view.totalEnrolledStudents,
        usernames: view.attendance.map((row) => row.username).sort(),
      };
    };

    expect(await summary(instructor)).toEqual({
      present: 1,
      enrolled: 2,
      usernames: [room.classmate.username, room.student.username].sort(),
    });
    expect(await summary(await as(room.otherMentor))).toEqual({
      present: 0,
      enrolled: 1,
      usernames: [room.classmate.username],
    });
  });

  describe("percentages", () => {
    const percentage = async (api: Api) =>
      (await api.attendances.getAttendanceOfAllStudents()).find(
        ({ username }) => username === room.student.username,
      )?.percentage;

    it("count attended classes out of all classes of the course", async () => {
      await createClass(room.course);
      await upload([{ username: room.student.username, Duration: 60 }]);
      expect(await percentage(instructor)).toBe(50);
      expect(await percentage(await as(room.mentor))).toBe(50);
    });

    it("for a mentor ignore other courses", async () => {
      const second = await createClass(await createCourse(room.instructor));
      await upload([{ username: room.student.username, Duration: 60 }]);
      await db.attendance.create({
        data: {
          classId: second.id,
          username: room.student.username,
          attended: true,
        },
      });
      expect(await percentage(await as(room.mentor))).toBe(100);
    });
  });

  it("feeds the course report", async () => {
    await createClass(room.course);
    await upload([{ username: room.student.username, Duration: 60 }]);
    const report = await instructor.report.generateReport({
      courseId: room.course.id,
    });
    const row = report.find(
      ({ username }) => username === room.student.username,
    );
    expect(Number(row?.attendance)).toBe(50);
  });
});
