import { beforeAll, describe, expect, it } from "vitest";

import type { Classroom, TestUser } from "./harness/factories";
import { createClassroom, createSubmission } from "./harness/factories";
import { as } from "./harness/session";

describe("opening a class", () => {
  let room: Classroom;
  let mine: string;
  let theirs: string;

  beforeAll(async () => {
    room = await createClassroom();
    mine = (await createSubmission(room.enrollment, room.assignment)).id;
    theirs = (await createSubmission(room.classmateEnrollment, room.assignment))
      .id;
  });

  const open = async (user: TestUser) => {
    const api = await as(user);
    const cls = await api.classes.getClassDetails({ id: room.cls.id });
    expect(cls.attachments.map(({ id }) => id)).toEqual([room.assignment.id]);
    return JSON.stringify(cls);
  };

  it("never shows a student the submissions of a classmate", async () => {
    expect(await open(room.student)).not.toContain(theirs);
    expect(await open(room.classmate)).not.toContain(mine);
  });

  it("never shows a mentor the submissions of another mentor's students", async () => {
    expect(await open(room.mentor)).not.toContain(theirs);
    expect(await open(room.otherMentor)).not.toContain(mine);
  });

  it("opens for the instructor", async () => {
    await open(room.instructor);
  });
});
