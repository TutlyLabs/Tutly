import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import { createClassroom } from "./harness/factories";
import { createTest, fromNow, paperOf, seat } from "./harness/papers";
import { as } from "./harness/session";

let room: Classroom;
let teacher: Api["outcomes"];
let courseId: string;

const switchOn = (organizationId: string, isOn = true) =>
  db.organization.update({
    where: { id: organizationId },
    data: { modules: { course_outcomes: isOn } },
    select: { id: true },
  });

const outcomesOf = async (user: TestUser) => (await as(user)).outcomes;

beforeEach(async () => {
  room = await createClassroom();
  courseId = room.course.id;
  await switchOn(room.organization.id);
  teacher = await outcomesOf(room.instructor);
});

const write = async (
  user: TestUser,
  testId: string,
  answers: Record<string, string | string[]>,
) => {
  const { papers } = await as(user);
  const { questions, sittingId } = paperOf(
    await papers.enter({ testId, seat: seat("a") }),
  );
  await papers.handIn({
    sittingId,
    tab: seat("a").tab,
    changes: {
      answers: Object.fromEntries(
        questions.flatMap(({ kind, number, options }) => {
          const answer = answers[kind];
          if (answer === undefined) return [];
          return [
            [
              String(number),
              options && Array.isArray(answer)
                ? answer.map((text) => options.indexOf(text))
                : answer,
            ],
          ];
        }),
      ),
    },
  });
};

const names = ["Take vital signs", "Recognise pain", "Care for a wound"];
const saveNames = () =>
  teacher.save({ courseId, outcomes: names.map((text) => ({ text })) });

describe("the outcomes of a course", () => {
  it("count who reached a question among those who answered it", async () => {
    await saveNames();
    const { id: testId } = await createTest(room, {
      kinds: ["one", "blanks", "output"],
    });
    await write(room.student, testId, {
      SINGLE_CHOICE: ["right"],
      BLANKS: ["last", "nothing"],
    });
    await write(room.classmate, testId, {
      SINGLE_CHOICE: ["wrong"],
      BLANKS: ["last", "first"],
    });
    const { questions, rules, outcomes } = await teacher.get({ courseId });
    expect(outcomes).toEqual(
      names.map((text, index) => ({ number: index + 1, text })),
    );
    expect(rules).toEqual({ answer: 60, levels: [50, 60, 70] });
    expect(
      questions.map(({ answered, reached }) => [reached, answered]),
    ).toEqual([
      [1, 2],
      // Half of the marks is not enough.
      [1, 2],
      // Left empty by both.
      [0, 0],
    ]);
    expect(questions[2]).toMatchObject({
      text: "What does it print?",
      test: { id: testId },
      number: 3,
      isPicked: false,
      outcomes: [],
    });
  });

  it("belong to a question as the paper says, or as somebody chose", async () => {
    await saveNames();
    await createTest(room, { kinds: ["one", "blanks"] });
    const before = await teacher.get({ courseId });
    const [first, second] = before.questions.map(({ id }) => id);
    await db.question.update({
      where: { id: first },
      data: { outcome: "CO2, CO3" },
    });
    const now = async () =>
      (await teacher.get({ courseId })).questions.map(
        ({ outcomes }) => outcomes,
      );
    expect(await now()).toEqual([[2, 3], []]);
    await Promise.all([
      teacher.setOutcome({ courseId, questionId: first!, outcome: null }),
      teacher.setOutcome({ courseId, questionId: second!, outcome: 3 }),
    ]);
    expect(await now()).toEqual([[], [3]]);
  });

  it("keep their number when others go, and lose their questions with them", async () => {
    await saveNames();
    // Nothing belongs to them yet, so they are counted from 1 again.
    await teacher.save({
      courseId,
      outcomes: [{ number: 2, text: "Pain" }, { text: "Wounds" }],
    });
    expect((await teacher.get({ courseId })).outcomes).toEqual([
      { number: 1, text: "Pain" },
      { number: 2, text: "Wounds" },
    ]);

    await createTest(room, { kinds: ["one", "blanks"] });
    const { questions } = await teacher.get({ courseId });
    for (const [index, { id }] of questions.entries()) {
      await teacher.setOutcome({
        courseId,
        questionId: id,
        outcome: index + 1,
      });
    }
    await teacher.save({
      courseId,
      outcomes: [{ number: 2, text: "Care for wounds" }, { text: "Talk" }],
    });
    const after = await teacher.get({ courseId });
    expect(after.outcomes).toEqual([
      { number: 2, text: "Care for wounds" },
      { number: 3, text: "Talk" },
    ]);
    expect(after.questions.map(({ outcomes }) => outcomes)).toEqual([[], [2]]);
  });

  it("leave out drafts, and need a question of this course", async () => {
    await saveNames();
    await createTest(room, { opensAt: null, closesAt: null });
    expect((await teacher.get({ courseId })).questions).toEqual([]);
    const other = await createClassroom();
    await createTest(other, { opensAt: fromNow(5) });
    await expectDenied(
      teacher.setOutcome({ courseId, questionId: "question-x", outcome: 1 }),
    );
  });
});

describe("who may see and change them", () => {
  it("is whoever runs the course, once the college has switched it on", async () => {
    const other = await createClassroom();
    await switchOn(other.organization.id);
    for (const user of [room.mentor, room.student, other.instructor]) {
      await expectDenied((await outcomesOf(user)).get({ courseId }));
    }
    await switchOn(room.organization.id, false);
    await expectDenied((await outcomesOf(room.instructor)).get({ courseId }));
  });

  it("lets only a head change how it is counted", async () => {
    const rules = {
      answer: 40,
      levels: [40, 50, 60] as [number, number, number],
    };
    expect((await teacher.get({ courseId })).canChangeRules).toBe(false);
    await expectDenied(teacher.setRules({ courseId, rules }));

    await db.course.update({
      where: { id: courseId },
      data: { courseAdmins: { connect: { id: room.instructor.id } } },
      select: { id: true },
    });
    const head = await outcomesOf(room.instructor);
    await head.setRules({ courseId, rules });
    expect(await head.get({ courseId })).toMatchObject({
      rules,
      canChangeRules: true,
    });
    await expect(
      head.setRules({ courseId, rules: { answer: 40, levels: [50, 50, 60] } }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
