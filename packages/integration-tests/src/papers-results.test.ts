import { beforeAll, describe, expect, it } from "vitest";

import type { Prisma } from "@tutly/db";
import { tellMarks } from "@tutly/api/jobs/tell-marks";
import { tellTest } from "@tutly/api/jobs/tell-test";
import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { PaperOptions } from "./harness/papers";
import type { Api } from "./harness/session";
import { expectDenied, expectError } from "./harness/expect";
import { createClassroom, createUser, enroll } from "./harness/factories";
import {
  createTest,
  fromNow,
  paperOf,
  QUESTIONS,
  seat,
  SECRET,
  stored,
} from "./harness/papers";
import { as } from "./harness/session";

describe("marks and results", () => {
  let room: Classroom;
  let teacher: Api;
  let mentor: Api;
  let student: Api;
  let classmate: Api;

  beforeAll(async () => {
    room = await createClassroom();
    [teacher, mentor, student, classmate] = await Promise.all([
      as(room.instructor),
      as(room.mentor),
      as(room.student),
      as(room.classmate),
    ]);
  });

  /** Writes a test. Answers by kind of question, `right` for a right choice. */
  const write = async (
    testId: string,
    answers: Partial<Record<string, string | string[]>>,
    who = student,
  ) => {
    const { questions, sittingId } = paperOf(
      await who.papers.enter({ testId, seat: seat("a") }),
    );
    const given = Object.fromEntries(
      questions.flatMap(({ kind, number, options }) => {
        const answer = answers[kind];
        if (answer === undefined) return [];
        const value =
          options && Array.isArray(answer)
            ? answer.map((text) => options.indexOf(text))
            : answer;
        return [[String(number), value]];
      }),
    );
    await who.papers.handIn({
      sittingId,
      tab: seat("a").tab,
      changes: { answers: given },
    });
    return sittingId;
  };

  const close = (testId: string) =>
    db.attachment.update({
      where: { id: testId },
      data: { dueDate: fromNow(-1) },
      select: { id: true },
    });

  const newTest = async (options?: PaperOptions) =>
    (await createTest(room, options)).id;

  const pointsOf = (testId: string) =>
    db.point.findMany({
      where: { submissions: { attachmentId: testId } },
      select: { score: true, maxScore: true, submissionId: true },
    });

  it("releases marks first and answers later, and takes both back", async () => {
    const testId = await newTest({ kinds: ["one", "blanks", "output"] });
    const release = (marks: boolean, answers: boolean) =>
      teacher.papers.release({ testId, marks, answers });
    await write(testId, {
      SINGLE_CHOICE: ["right"],
      BLANKS: ["last", "nothing"],
      OUTPUT: "42",
    });
    expect(await student.papers.myResult({ testId })).toBeNull();
    await expectError(release(true, false), "CONFLICT");
    await close(testId);
    await expectError(release(false, true), "CONFLICT");

    await release(true, false);
    const marks = await student.papers.myResult({ testId });
    expect(marks).toEqual({
      total: 125,
      max: 150,
      parts: [{ title: "Part A", points: 125, max: 150 }],
      questions: null,
    });
    // Half a mark is rounded up for the sums of other pages.
    expect(await pointsOf(testId)).toMatchObject([{ score: 1, maxScore: 2 }]);

    await release(true, true);
    const all = await student.papers.myResult({ testId });
    const answered = all?.questions?.find(
      ({ kind }) => kind === "SINGLE_CHOICE",
    );
    expect(answered).toMatchObject({ mark: 50, explanation: SECRET });
    expect(answered?.rightAnswer).toEqual([
      answered?.options?.indexOf("right"),
    ]);
    expect(answered?.given).toEqual(answered?.rightAnswer);
    expect(JSON.stringify(all)).not.toContain("secret-id");

    await release(false, false);
    expect(await student.papers.myResult({ testId })).toBeNull();
    expect(await pointsOf(testId)).toEqual([]);
  });

  it("shows both sides of a match beside the right pairs", async () => {
    const testId = await newTest({ kinds: ["match"] });
    await write(testId, {});
    await close(testId);
    await teacher.papers.release({ testId, marks: true, answers: true });
    const mine = await student.papers.myResult({ testId });
    const [match] = mine!.questions!;
    expect([...match!.right!].sort()).toEqual(["eins", "zwei"]);
    expect(match?.given).toBeNull();
    const places = match!.rightAnswer as number[];
    expect(places.map((place) => match!.right![place])).toEqual(
      match!.left!.map((word) => ({ one: "eins", two: "zwei" })[word]),
    );
  });

  it("waits until every text is read, without showing names", async () => {
    const testId = await newTest({ kinds: ["one", "text"] });
    await write(testId, { SINGLE_CHOICE: ["right"], TEXT: "Because of that" });
    await write(testId, { TEXT: "No idea" }, classmate);
    await close(testId);
    const release = () =>
      teacher.papers.release({ testId, marks: true, answers: false });
    await expect(release()).rejects.toThrow("2 tests with answers");

    const { questions, unread } = await teacher.papers.results({ testId });
    expect(unread).toBe(2);
    const item = questions.find(({ kind }) => kind === "TEXT")!.item;
    const answers = await teacher.papers.answersToRead({ testId, item });
    expect(answers.map(({ answer }) => answer).sort()).toEqual([
      "Because of that",
      "No idea",
    ]);
    expect(JSON.stringify(answers)).not.toContain(room.student.name);
    expect(await mentor.papers.answersToRead({ testId, item })).toHaveLength(1);

    const [first, second] = answers;
    const mark = (
      { sittingId, number }: (typeof answers)[number],
      points: number | null,
      who = teacher,
    ) =>
      who.papers.giveMarks({ testId, sittingId, number, points, note: "Good" });
    await expectError(mark(first!, 51), "BAD_REQUEST");
    await mark(first!, 25);
    await mark(second!, 0);
    await mark(first!, null);
    await expect(release()).rejects.toThrow("1 test with answers");
    await mark(first!, 25);
    await release();
    expect(await pointsOf(testId)).toHaveLength(2);

    await teacher.papers.release({ testId, marks: true, answers: true });
    const mine = await student.papers.myResult({ testId });
    expect(mine?.questions?.find(({ kind }) => kind === "TEXT")).toMatchObject({
      note: "Good",
      rightAnswer: SECRET,
    });
  });

  it("counts again after a wrong key, also for released marks", async () => {
    const testId = await newTest({ kinds: ["one"] });
    const sittingId = await write(testId, { SINGLE_CHOICE: ["wrong"] });
    await close(testId);
    await teacher.papers.release({ testId, marks: true, answers: false });
    expect(await pointsOf(testId)).toMatchObject([{ score: 0 }]);

    const { questions } = await teacher.papers.results({ testId });
    await db.question.update({
      where: { id: questions[0]!.question! },
      data: { answer: { right: ["secret-id-1"] } },
    });
    const change = { groups: [{ by: 50, students: 1 }], students: 1 };
    const count = (isPreview: boolean) =>
      teacher.papers.countAgain({ testId, isPreview });
    expect(await count(true)).toEqual(change);
    expect(await count(false)).toEqual(change);
    expect(await count(true)).toEqual({ groups: [], students: 0 });
    const { sitting } = await stored(sittingId);
    expect(sitting.marks?.total).toBe(50);
    expect(await pointsOf(testId)).toMatchObject([{ score: 1 }]);
    expect((await student.papers.myResult({ testId }))?.total).toBe(50);
  });

  it("lists everybody by roll number, and how each question went", async () => {
    const own = await createClassroom();
    const boss = await as(own.instructor);
    const { id: testId } = await createTest(own, { kinds: ["one", "blanks"] });
    const people: TestUser[] = [own.student, own.classmate];
    for (let i = 0; i < 10; i++) {
      const user = await createUser(own.organization);
      await enroll(user, own.course, own.mentor);
      people.push(user);
    }
    const rolls = people.map((_, i) => `21A${String(99 - i).padStart(3, "0")}`);
    await db.profile.createMany({
      data: people.map((user, i) => ({
        userId: user.id,
        academicDetails: {
          rollNumber: rolls[i],
          section: "B",
        } satisfies Prisma.InputJsonObject,
      })),
    });
    // The best know the blanks and still choose another option than the key.
    for (const [i, user] of people.slice(0, 11).entries())
      await write(
        testId,
        {
          SINGLE_CHOICE: [i < 6 ? "wrong" : "right"],
          BLANKS: i < 6 ? ["last", "first"] : [],
        },
        await as(user),
      );
    await close(testId);

    const results = await boss.papers.results({ testId });
    expect(results).toMatchObject({ handedIn: 11, absent: 1, max: 100 });
    expect(results.rows.map(({ rollNumber }) => rollNumber)).toEqual(
      [...rolls].sort(),
    );
    const absent = results.rows.find(({ stand }) => stand === "absent");
    expect(absent).toMatchObject({
      username: people[11]!.username,
      total: null,
    });
    expect(results.rows[11]).toMatchObject({ section: "B", total: 50 });
    const [one, blanks] = results.questions;
    expect(one?.options?.[1]?.isPreferred).toBe(true);
    expect(one).toMatchObject({
      asked: 11,
      right: 5,
      note: "CHECK_ANSWER",
      options: [
        { text: "right", isRight: true, chosen: 5 },
        { text: "wrong", isRight: false, chosen: 6 },
        { text: "also wrong", isRight: false, chosen: 0 },
      ],
    });
    expect(blanks).toMatchObject({ asked: 11, empty: 5, right: 6 });
    await boss.papers.keepAnswer({ testId, item: one!.item });
    const checked = await boss.papers.results({ testId });
    expect(checked.questions[0]?.note).toBeNull();
  });

  it("corrects the right answer for one test, and shows it first", async () => {
    const testId = await newTest({ kinds: ["one"] });
    const sittingId = await write(testId, { SINGLE_CHOICE: ["wrong"] });
    await write(testId, { SINGLE_CHOICE: ["right"] }, classmate);
    await close(testId);
    const { questions } = await teacher.papers.results({ testId });
    const { item, question } = questions[0]!;
    const correct = (right: number[], isPreview: boolean) =>
      teacher.papers.correctAnswer({ testId, item, right, isPreview });

    const swapped = await correct([1], true);
    expect(swapped).toEqual({
      groups: [
        { by: 50, students: 1 },
        { by: -50, students: 1 },
      ],
      students: 2,
    });
    expect((await stored(sittingId)).sitting.marks?.total).toBe(0);
    // Both count, so nobody loses anything.
    expect(await correct([0, 1], false)).toMatchObject({ students: 1 });
    expect((await stored(sittingId)).sitting.marks?.total).toBe(50);
    const after = await teacher.papers.results({ testId });
    expect(after.questions[0]).toMatchObject({
      right: 2,
      options: [{ isRight: true }, { isRight: true }, { isRight: false }],
    });
    // Saving the test again, such as for its name, keeps the correction.
    const saved = await teacher.papers.getTest({ testId });
    await teacher.papers.saveTest({
      testId,
      courseId: saved.courseId,
      title: "A better name",
      opensAt: saved.opensAt,
      closesAt: saved.closesAt,
      minutes: null,
      paper: saved.paper,
    });
    expect(
      await teacher.papers.countAgain({ testId, isPreview: true }),
    ).toEqual({ groups: [], students: 0 });
    // The question in the bank stays as it is.
    const { content } = await teacher.questions.get({ id: question! });
    expect(content.answer).toMatchObject({ right: ["secret-id-0"] });
    await expectError(correct([9], true), "BAD_REQUEST");

    await teacher.papers.release({ testId, marks: true, answers: true });
    const mine = await student.papers.myResult({ testId });
    expect(mine?.questions?.[0]?.rightAnswer).toHaveLength(2);
  });

  it("tells everybody once that the marks are out", async () => {
    const testId = await newTest({ kinds: ["one"] });
    await write(testId, { SINGLE_CHOICE: ["right"] });
    await close(testId);
    await db.featureFlag.upsert({
      where: { key: "notifications" },
      create: {
        key: "notifications",
        enabled: true,
        payload: { everyone: false, testUserIds: [room.student.id] },
      },
      update: { payload: { everyone: false, testUserIds: [room.student.id] } },
    });
    await teacher.papers.release({ testId, marks: true, answers: false });
    const context = {
      db,
      jobId: "test",
      attempt: 1,
      reportProgress: async () => {},
    };
    await tellMarks.run({ testId }, context);
    await tellMarks.run({ testId }, context);
    const told = await db.notification.findMany({
      where: { customLink: { contains: testId } },
    });
    expect(told).toMatchObject([
      {
        intendedForId: room.student.id,
        message: expect.stringContaining("Your marks are out") as string,
      },
    ]);
  });

  it("tells those who write it that a test is planned, once", async () => {
    const mine = room.student;
    const testId = (
      await createTest(room, {
        opensAt: fromNow(60),
        closesAt: fromNow(120),
        only: [mine.username],
      })
    ).id;
    const context = {
      db,
      jobId: "test",
      attempt: 1,
      reportProgress: async () => {},
    };
    await tellTest.run({ testId }, context);
    await tellTest.run({ testId }, context);
    const told = await db.notification.findMany({
      where: { customLink: { contains: testId } },
    });
    expect(told).toMatchObject([
      {
        intendedForId: mine.id,
        message: expect.stringContaining("A test is planned") as string,
      },
    ]);
  });

  it("keeps results from everybody else", async () => {
    const testId = await newTest({ kinds: ["one", "text"] });
    const sittingId = await write(testId, { TEXT: QUESTIONS.text!.text });
    const { username } = room.student;
    const elsewhere = await createClassroom();
    const calls = (api: Api) => [
      api.papers.results({ testId }),
      api.papers.studentTest({ testId, username }),
      api.papers.answersToRead({ testId, item: "item-1" }),
      api.papers.giveMarks({ testId, sittingId, number: 1, points: 50 }),
      api.papers.countAgain({ testId }),
      api.papers.release({ testId, marks: true, answers: false }),
    ];
    for (const user of [room.student, elsewhere.instructor, elsewhere.mentor])
      await Promise.all(calls(await as(user)).map(expectDenied));

    const colleague = await as(room.otherMentor);
    await expectDenied(colleague.papers.studentTest({ testId, username }));
    await expectDenied(
      colleague.papers.giveMarks({ testId, sittingId, number: 1, points: 50 }),
    );
    await expectDenied(mentor.papers.countAgain({ testId }));
    await expectDenied(
      mentor.papers.release({ testId, marks: true, answers: false }),
    );
    const own = await mentor.papers.results({ testId });
    expect(own.rows.map((row) => row.username)).toEqual([username]);
    const seen = await mentor.papers.studentTest({ testId, username });
    expect(seen.test?.questions).toHaveLength(2);
  });
});
