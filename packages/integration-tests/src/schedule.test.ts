import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import {
  createAssignment,
  createClass,
  createClassroom,
  createCourse,
} from "./harness/factories";
import { as } from "./harness/session";

let room: Classroom;
let student: Api;

beforeEach(async () => {
  room = await createClassroom();
  student = await as(room.student);
});

const at = (time: string) => new Date(`2030-03-10T${time}Z`);
const day = { from: at("00:00:00"), to: new Date("2030-03-11T00:00:00Z") };

const eventsOf = async (type: string, range?: { from: Date; to: Date }) =>
  (await student.schedule.getScheduleData(range)).events.filter(
    (event) => event.type === type,
  );

describe("the schedule", () => {
  it("gives an assignment one moment, for the viewer's own calendar day", async () => {
    // Early morning in India is still the day before in UTC.
    const createdAt = at("23:30:00");
    const { id } = await createAssignment(room.cls, { createdAt });
    expect(await eventsOf("Assignment", day)).toMatchObject([
      {
        startDate: createdAt,
        endDate: createdAt,
        allDay: true,
        link: `/assignments/detail?id=${id}`,
      },
    ]);
  });

  it("uses the time of a live class, and two hours without an end", async () => {
    const live = await createClass(room.course, { createdAt: at("01:00:00") });
    await db.class.update({
      where: { id: live.id },
      data: {
        classType: "LIVE",
        startTime: at("15:00:00"),
        endTime: at("15:45:00"),
      },
    });
    const recorded = await createClass(room.course, {
      createdAt: at("09:00:00"),
    });
    const events = await eventsOf("Class", day);
    const link = (id: string) =>
      `/courses/class?id=${room.course.id}&classId=${id}`;
    expect(events).toHaveLength(2);
    expect(events.find((event) => event.link === link(live.id))).toMatchObject({
      startDate: at("15:00:00"),
      endDate: at("15:45:00"),
    });
    expect(
      events.find((event) => event.link === link(recorded.id)),
    ).toMatchObject({ startDate: at("09:00:00"), endDate: at("11:00:00") });
  });

  it("includes assignments without a class and leaves out other courses", async () => {
    const createdAt = at("08:00:00");
    const loose = await createAssignment(room.cls, {
      classId: null,
      createdAt,
    });
    const elsewhere = await createCourse(room.instructor);
    await createAssignment(await createClass(elsewhere), { createdAt });
    const links = (await eventsOf("Assignment", day)).map(({ link }) => link);
    expect(links).toEqual([`/assignments/detail?id=${loose.id}`]);
  });

  it("returns only the asked range, and everything without one", async () => {
    await createAssignment(room.cls, { createdAt: at("08:00:00") });
    await createAssignment(room.cls, {
      createdAt: new Date("2031-01-01T08:00:00Z"),
    });
    expect(await eventsOf("Assignment", day)).toHaveLength(1);
    // The classroom starts with one assignment.
    expect(await eventsOf("Assignment")).toHaveLength(3);
  });
});
