import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import {
  createClassroom,
  createOrganization,
  createUser,
} from "./harness/factories";
import { as } from "./harness/session";

let room: Classroom;
let student: Api;
let mentor: Api;
let classId: string;

beforeEach(async () => {
  room = await createClassroom();
  classId = room.cls.id;
  student = await as(room.student);
  mentor = await as(room.mentor);
});

const questions = async (api: Api) =>
  (await api.doubts.ofClass({ classId })).items;

describe("questions about a class", () => {
  it("are asked, answered and counted", async () => {
    const first = await student.doubts.ask({ classId, text: " Why a key? " });
    const second = await student.doubts.ask({
      classId,
      text: "And an index?",
      atSec: 1122,
    });
    await mentor.doubts.answer({ questionId: first.id, text: "To keep state" });

    const classmate = await as(room.classmate);
    const { items, total } = await classmate.doubts.ofClass({ classId });
    expect(total).toBe(2);
    expect(items).toMatchObject([
      { id: second.id, atSec: 1122, answers: [] },
      {
        id: first.id,
        text: "Why a key?",
        atSec: null,
        by: { id: room.student.id, role: "STUDENT" },
        answers: [
          {
            text: "To keep state",
            by: { username: room.mentor.username, role: "MENTOR" },
          },
        ],
      },
    ]);
    expect(
      (await student.doubts.getDoubtById({ id: first.id }))?.doubt,
    ).toMatchObject({
      description: "Why a key?",
      course: { id: room.course.id },
    });
  });

  it("can be corrected by who wrote them, and by nobody else", async () => {
    const { id } = await student.doubts.ask({ classId, text: "Wyh?" });
    await student.doubts.change({ kind: "question", id, text: "Why?" });
    const reply = await mentor.doubts.answer({
      questionId: id,
      text: "Bcause",
    });
    const answer = { kind: "answer", id: reply.id, text: "Because" } as const;
    await mentor.doubts.change(answer);
    expect(await questions(student)).toMatchObject([
      { text: "Why?", answers: [{ text: "Because" }] },
    ]);
    const teacher = await as(room.instructor);
    await expectDenied(teacher.doubts.change(answer));
    await expectDenied(student.doubts.change(answer));
    await expectDenied(
      teacher.doubts.change({ kind: "question", id, text: "No" }),
    );
  });

  it("tell whoever asked about an answer, but not about their own", async () => {
    const { id: questionId } = await student.doubts.ask({
      classId,
      text: "Why?",
    });
    await student.doubts.answer({ questionId, text: "Found it" });
    await mentor.doubts.answer({ questionId, text: "Well done" });
    const notices = await db.notification.findMany({
      where: { eventType: "DOUBT_RESPONDED", intendedForId: room.student.id },
    });
    expect(notices).toMatchObject([
      {
        causedById: room.mentor.id,
        message: `${room.mentor.name} answered your question`,
        customLink: `/courses/class?id=${room.course.id}&classId=${classId}`,
      },
    ]);
  });

  it("are deleted by their author or by those who run the course", async () => {
    const ask = () => student.doubts.ask({ classId, text: "Why?" });
    const mine = await ask();
    const other = await ask();
    const answer = await mentor.doubts.answer({
      questionId: other.id,
      text: "Because",
    });
    const classmate = await as(room.classmate);
    await expectDenied(
      classmate.doubts.deleteQuestion({ questionId: mine.id }),
    );
    await expectDenied(classmate.doubts.deleteAnswer({ answerId: answer.id }));
    await expectDenied(student.doubts.deleteAnswer({ answerId: answer.id }));

    await student.doubts.deleteQuestion({ questionId: mine.id });
    const instructor = await as(room.instructor);
    await instructor.doubts.deleteAnswer({ answerId: answer.id });
    expect(await questions(student)).toMatchObject([
      { id: other.id, answers: [] },
    ]);
    await instructor.doubts.deleteQuestion({ questionId: other.id });
    expect(await questions(student)).toEqual([]);
  });

  it("stay in the course when the class is deleted", async () => {
    const { id } = await student.doubts.ask({ classId, text: "Why?" });
    const instructor = await as(room.instructor);
    await instructor.classes.deleteClass({ classId });
    const found = await student.doubts.getDoubtById({ id });
    expect(found?.doubt).toMatchObject({
      classId: null,
      courseId: room.course.id,
    });
  });

  it("are closed to people outside the course", async () => {
    const { id: questionId } = await student.doubts.ask({
      classId,
      text: "Why?",
    });
    const elsewhere = await createOrganization();
    for (const user of [
      room.outsider,
      await createUser(elsewhere, { role: "INSTRUCTOR" }),
      await createUser(elsewhere, { role: "ADMIN" }),
    ]) {
      const { doubts } = await as(user);
      await expectDenied(doubts.ofClass({ classId }));
      await expectDenied(doubts.ask({ classId, text: "Hello" }));
      await expectDenied(doubts.answer({ questionId, text: "Hello" }));
      await expectDenied(doubts.deleteQuestion({ questionId }));
    }
  });
});
