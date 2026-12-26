import { beforeAll, describe, expect, it } from "vitest";

import { deleteOldRecords } from "@tutly/api/lib/papers/forget";
import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied, expectError } from "./harness/expect";
import { createClassroom } from "./harness/factories";
import {
  createTest,
  fromNow,
  kindsOf,
  letTimeRunOut,
  paperOf,
  seat,
  SECRET,
  stored,
} from "./harness/papers";
import { as } from "./harness/session";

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

const enter = async (testId: string, who = student) =>
  paperOf(await who.papers.enter({ testId, seat: seat("a") }));

const close = (testId: string) =>
  db.attachment.update({
    where: { id: testId },
    data: { dueDate: fromNow(-1) },
    select: { id: true },
  });

const late = (answers: Record<string, number[]>, writtenAt = fromNow(-3)) =>
  Object.fromEntries(
    Object.entries(answers).map(([number, given]) => [
      number,
      { given, writtenAt },
    ]),
  );

describe("answers that arrive after the end", () => {
  /** One question for half a mark, answered wrong before the internet failed. */
  const offlineOverTheEnd = async () => {
    const { id: testId } = await createTest(room, { kinds: ["one"] });
    const { sittingId, questions } = await enter(testId);
    const options = questions[0]!.options!;
    await student.papers.save({
      sittingId,
      tab: seat("a").tab,
      changes: { answers: { "1": [options.indexOf("wrong")] } },
    });
    await letTimeRunOut(sittingId);
    const right = [options.indexOf("right")];
    return { testId, sittingId, right };
  };

  it("wait beside the test until a teacher decides", async () => {
    const { testId, sittingId, right } = await offlineOverTheEnd();
    const written = fromNow(-3);
    const sent = await student.papers.sendLate({
      sittingId,
      answers: late({ "1": right, "9": [0] }, written),
      offlineSince: fromNow(-8),
    });
    expect(sent).toMatchObject({ answers: 1, handedIn: { by: "time" } });
    // The same again changes nothing.
    await student.papers.sendLate({
      sittingId,
      answers: late({ "1": right }, written),
      offlineSince: fromNow(-8),
    });
    const before = await stored(sittingId);
    expect(before.sitting.marks?.total).toBe(0);
    expect((await student.papers.front({ testId })).late).toEqual({
      answers: 1,
      isCounted: null,
    });

    await close(testId);
    expect(await teacher.papers.results({ testId })).toMatchObject({
      late: 1,
    });
    await expect(
      teacher.papers.release({ testId, marks: true, answers: false }),
    ).rejects.toThrow("came late");
    const { username } = room.student;
    const seen = await teacher.papers.studentTest({ testId, username });
    expect(seen.test?.late).toMatchObject({
      isCounted: null,
      offlineSince: expect.any(Date) as Date,
      answers: [
        {
          number: 1,
          given: right,
          writtenAt: written,
          markBefore: 0,
          markWith: 50,
        },
      ],
    });
    const decide = (who: Api, isCounted: boolean) =>
      who.papers.decideLate({ testId, username, isCounted });
    await expectDenied(decide(mentor, true));
    await expectDenied(decide(student, true));

    await decide(teacher, true);
    const { sitting, data } = await stored(sittingId);
    expect(sitting.marks?.total).toBe(50);
    expect(data).toMatchObject({ answers: { "1": right } });
    // What it replaced can still be read.
    const after = await teacher.papers.studentTest({ testId, username });
    expect(after.test?.late).toMatchObject({
      isCounted: true,
      answers: [{ given: right, markBefore: 0, markWith: 50 }],
    });
    expect(kindsOf(sitting)).toEqual([
      "started",
      "timeOver",
      "offline",
      "lateAnswers",
      "lateAnswers",
      "countedLate",
    ]);
    expect(sitting.log[2]?.seconds).toBeGreaterThanOrEqual(8 * 60 - 5);
    await expectError(decide(teacher, false), "CONFLICT");
    // Nothing more is taken once it is decided.
    expect(
      await student.papers.sendLate({
        sittingId,
        answers: late({ "1": [] }),
        offlineSince: null,
      }),
    ).toMatchObject({ answers: 0 });
  });

  it("just count when they were on their way as the teacher ended it", async () => {
    const { id: testId } = await createTest(room, { kinds: ["one"] });
    const { sittingId, questions } = await enter(testId);
    const right = [questions[0]!.options!.indexOf("right")];
    const send = (given: number[]) =>
      student.papers.sendLate({
        sittingId,
        answers: late({ "1": given }, new Date()),
        offlineSince: null,
      });
    await teacher.papers.end({ testId, username: room.student.username });
    expect(await send(right)).toMatchObject({
      answers: 0,
      handedIn: { by: "teacher", answered: 1 },
    });
    const { sitting, data } = await stored(sittingId);
    expect(data).toMatchObject({ answers: { "1": right } });
    expect(sitting.marks?.total).toBe(50);
    expect(sitting.late).toBeUndefined();
    expect(kindsOf(sitting)).toEqual(["started", "ended"]);

    // A moment later a teacher has to decide.
    await db.submission.update({
      where: { id: sittingId },
      data: { submissionDate: new Date(Date.now() - 11_000) },
    });
    expect(await send([])).toMatchObject({ answers: 1 });
    expect((await stored(sittingId)).sitting.marks?.total).toBe(50);
  });

  it("can be left out", async () => {
    const { testId, sittingId, right } = await offlineOverTheEnd();
    await student.papers.sendLate({
      sittingId,
      answers: late({ "1": right }),
      offlineSince: null,
    });
    await teacher.papers.decideLate({
      testId,
      username: room.student.username,
      isCounted: false,
    });
    expect((await stored(sittingId)).sitting.marks?.total).toBe(0);
    await close(testId);
    await teacher.papers.release({ testId, marks: true, answers: false });
  });

  it("are not taken for a test that is open, handed in, or not one's own", async () => {
    const { id: testId } = await createTest(room, { kinds: ["one"] });
    const { sittingId } = await enter(testId);
    const send = (who = student) =>
      who.papers.sendLate({
        sittingId,
        answers: late({ "1": [0] }),
        offlineSince: null,
      });
    await expectError(send(), "CONFLICT");
    await student.papers.handIn({
      sittingId,
      tab: seat("a").tab,
      changes: {},
    });
    expect(await send()).toMatchObject({ answers: 0 });
    await expectDenied(send(classmate));
  });
});

describe("around the tests", () => {
  it("lists them for staff and for students", async () => {
    const own = await createClassroom();
    const [boss, guide, learner, other] = await Promise.all([
      as(own.instructor),
      as(own.mentor),
      as(own.student),
      as(own.classmate),
    ]);
    const draft = await createTest(own, { opensAt: null });
    const planned = await createTest(own, { opensAt: fromNow(30) });
    const open = await createTest(own, {
      needs: { [own.student.username]: { extraMinutes: 10 } },
    });
    const second = await createTest(own, { only: [own.classmate.username] });
    const done = await createTest(own, { kinds: ["one", "text"] });
    const writing = await enter(open.id, learner);
    const past = await enter(done.id, learner);
    await learner.papers.handIn({
      sittingId: past.sittingId,
      tab: seat("a").tab,
      changes: { answers: { "1": "x", "2": "y" } },
    });
    await close(done.id);

    const staff = await boss.papers.list({ courseId: own.course.id });
    const find = (id: string) => staff.find((test) => test.id === id);
    expect(staff).toHaveLength(5);
    expect(find(draft.id)?.stage).toBe("draft");
    expect(find(planned.id)?.stage).toBe("planned");
    expect(find(open.id)).toMatchObject({
      stage: "open",
      writing: 1,
      questions: 3,
      marks: 150,
    });
    expect(find(done.id)).toMatchObject({
      stage: "closed",
      handedIn: 1,
      unread: 1,
    });
    expect((await guide.papers.list({})).map(({ id }) => id)).not.toContain(
      draft.id,
    );

    const mine = await learner.papers.mine({});
    expect(mine.map(({ id }) => id)).toEqual([open.id, planned.id, done.id]);
    expect(mine[0]).toMatchObject({ stage: "writing", minutes: 40 });
    expect(mine[0]?.endsAt).toEqual(writing.endsAt);
    expect(mine[2]).toMatchObject({ stage: "handedIn", total: null });
    expect((await other.papers.mine({})).map(({ id }) => id)).toContain(
      second.id,
    );
    expect(await (await as(own.outsider)).papers.mine({})).toEqual([]);
    await expectDenied(learner.papers.list({}));
  });

  it("can be tried like a student, with nothing stored", async () => {
    const { id: testId } = await createTest(room, { opensAt: null });
    const tried = await teacher.papers.tryTest({ testId });
    expect(tried.questions).toHaveLength(3);
    expect(JSON.stringify(tried)).not.toContain(SECRET);
    expect(await db.submission.count({ where: { attachmentId: testId } })).toBe(
      0,
    );
    await expectDenied(student.papers.tryTest({ testId }));
    await expectDenied(mentor.papers.tryTest({ testId }));
  });

  it("can be given again to those who were not there", async () => {
    const { id: testId } = await createTest(room);
    await enter(testId);
    await teacher.papers.end({ testId });
    const { id } = await teacher.papers.copyTest({ testId, onlyAbsent: true });
    const { paper, opensAt } = await teacher.papers.getTest({ testId: id });
    expect(opensAt).toBeNull();
    expect(paper.only).toEqual([room.classmate.username]);
    expect(paper.messages).toEqual([]);
  });

  it("forgets what was noticed after the days of the college", async () => {
    const { id: testId } = await createTest(room, { kinds: ["one"] });
    const { sittingId } = await enter(testId);
    await student.papers.save({
      sittingId,
      tab: seat("a").tab,
      changes: { answers: { "1": [0] }, events: [{ kind: "left" }] },
    });
    await teacher.papers.end({ testId, username: room.student.username });
    const closedDaysAgo = (days: number) =>
      db.attachment.update({
        where: { id: testId },
        data: { dueDate: fromNow(-days * 24 * 60) },
        select: { id: true },
      });
    await closedDaysAgo(89);
    await deleteOldRecords(db);
    expect((await stored(sittingId)).sitting.log).not.toEqual([]);

    await closedDaysAgo(91);
    await deleteOldRecords(db);
    const { sitting, data } = await stored(sittingId);
    expect(sitting).toMatchObject({ log: [], left: 0 });
    expect(sitting.marks).toBeDefined();
    expect(data).toMatchObject({ answers: { "1": [0] } });
    const front = await student.papers.front({ testId });
    expect(front).toMatchObject({ record: [], handedIn: { by: null } });
  });
});
