import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Api } from "./harness/session";
import { addClass, createRoom, DAY } from "./harness/course";
import { expectDenied } from "./harness/expect";
import {
  createAssignment,
  createClassroom,
  createSubmission,
} from "./harness/factories";
import { as } from "./harness/session";

const daysAgo = (days: number) => new Date(Date.now() - days * DAY);

let room: Awaited<ReturnType<typeof createRoom>>;
let instructor: Api;
let mentor: Api;

beforeEach(async () => {
  room = await createRoom();
  instructor = await as(room.instructor);
  mentor = await as(room.mentor);
});

describe("the assignments of staff", () => {
  it("come with who handed in, their tests and their class", async () => {
    const early = await addClass(room.course, daysAgo(9), {
      title: "session-3",
    });
    const late = await addClass(room.course, daysAgo(2), {
      title: "session-4",
    });
    const cart = await createAssignment(early, { title: "Cart" });
    await db.attachment.update({
      where: { id: cart.id },
      data: {
        details: null,
        detailsJson: { type: "doc", content: [{ type: "paragraph" }] },
        testNames: { topics: [], tests: ["adds", "removes"] },
      },
    });
    const api = await createAssignment(late, { title: "Own API" });
    await db.attachment.update({
      where: { id: api.id },
      data: { details: "Build it" },
    });
    await createSubmission(room.enrollment, cart);
    await createSubmission(room.enrollment, cart);
    await createSubmission(room.classmateEnrollment, cart);

    const overview = await instructor.staffWork.overview();
    expect(overview).toMatchObject({
      courses: [
        {
          id: room.course.id,
          isOver: false,
          students: 2,
          assignments: 2,
          toMark: 3,
          withoutWork: 0,
        },
      ],
      work: [
        { title: "Own API", classNumber: 4, hasText: true, handedIn: 0 },
        {
          title: "Cart",
          classNumber: 3,
          hasText: false,
          tests: 2,
          handedIn: 2,
        },
      ],
    });
    expect(await instructor.menu.staff()).toMatchObject({ toMark: 3 });
  });

  it("show a mentor the own group", async () => {
    const cls = await addClass(room.course, daysAgo(2));
    const work = await createAssignment(cls);
    await createSubmission(room.classmateEnrollment, work);
    expect(await mentor.staffWork.overview()).toMatchObject({
      courses: [{ students: 1, assignments: 1, toMark: 0, withoutWork: 1 }],
      work: [{ id: work.id, handedIn: 0 }],
    });
  });

  it("of a course that is over are only counted until asked for", async () => {
    const work = await createAssignment(
      await addClass(room.course, daysAgo(90)),
    );
    await db.course.update({
      where: { id: room.course.id },
      data: { endDate: daysAgo(30) },
    });
    expect(await instructor.staffWork.overview()).toMatchObject({
      courses: [{ isOver: true, assignments: 1 }],
      work: [],
    });
    const input = { courseIds: [room.course.id] };
    expect(await instructor.staffWork.of(input)).toMatchObject([
      { id: work.id },
    ]);
  });

  it("are closed to students and to other colleges", async () => {
    const input = { courseIds: [room.course.id] };
    const student = await as(room.student);
    const elsewhere = await as((await createClassroom()).instructor);
    await expectDenied(student.staffWork.overview());
    await expectDenied(student.staffWork.of(input));
    await expectDenied(elsewhere.staffWork.of(input));
  });
});
