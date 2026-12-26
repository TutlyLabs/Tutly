import { beforeAll, describe, expect, it } from "vitest";

import { db } from "@tutly/db";
import { EMPTY_PAPER } from "@tutly/utils/papers";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied, expectError } from "./harness/expect";
import { createClassroom, createUser, enroll } from "./harness/factories";
import {
  createTest,
  fromNow,
  kindsOf,
  letTimeRunOut,
  MINUTE,
  paperOf,
  seat,
  stored,
} from "./harness/papers";
import { as } from "./harness/session";

describe("the room of a test", () => {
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

  const enter = async (testId: string, who = student, at = "a") =>
    paperOf(await who.papers.enter({ testId, seat: seat(at) }));

  const say = (
    sittingId: string,
    changes: Parameters<Api["papers"]["save"]>[0]["changes"] = {},
    who = student,
    at = "a",
  ) => who.papers.save({ sittingId, tab: seat(at).tab, changes });

  /** The server reads the room again only every two seconds. */
  const later = () => new Promise((resolve) => setTimeout(resolve, 2_050));

  const rowOf = (
    seen: Awaited<ReturnType<Api["papers"]["room"]>>,
    { username }: TestUser,
  ) => seen.rows.find((row) => row.username === username);

  it("shows who is writing, away, asking, online and done", async () => {
    const people = await Promise.all(
      Array.from({ length: 5 }, async () => {
        const user = await createUser(room.organization);
        await enroll(user, room.course, room.mentor);
        return { user, api: await as(user) };
      }),
    );
    const [away, asking, silent, done, online] = people as [
      (typeof people)[0],
      ...(typeof people)[number][],
    ];
    const test = await createTest(room, {
      watch: { ...EMPTY_PAPER.watch, oneDevice: true },
    });

    const writing = await enter(test.id);
    await say(writing.sittingId, {
      answers: { "1": [0], "2": ["x", ""], "3": null },
      events: [
        { kind: "paste", length: 40 },
        { kind: "paste", length: 9, isBlocked: true },
        { kind: "offline", seconds: 120 },
        { kind: "left" },
        { kind: "returned", seconds: 30 },
      ],
    });
    const gone = await enter(test.id, away.api);
    await say(gone.sittingId, { events: [{ kind: "left" }] }, away.api);
    await enter(test.id, asking!.api);
    await asking!.api.papers.enter({ testId: test.id, seat: seat("b") });
    const quiet = await enter(test.id, silent!.api);
    await db.submission.update({
      where: { id: quiet.sittingId },
      data: { updatedAt: fromNow(-3) },
    });
    const finished = await enter(test.id, done!.api);
    await done!.api.papers.handIn({
      sittingId: finished.sittingId,
      tab: seat("a").tab,
      changes: {},
    });
    await db.user.update({
      where: { id: online!.user.id },
      data: { lastSeen: new Date() },
    });

    const seen = await teacher.papers.room({ testId: test.id });
    expect(seen.counts).toEqual({
      writing: 4,
      handedIn: 1,
      online: 1,
      notStarted: 1,
      away: 1,
      silent: 1,
      waiting: 1,
    });
    expect(seen.rows).toHaveLength(7);
    expect(rowOf(seen, room.student)).toMatchObject({
      stand: "writing",
      answered: 2,
      questions: 3,
      pasted: 1,
      blocked: 1,
      offlineSeconds: 120,
      left: 1,
      leftSeconds: 30,
      awaySince: null,
      silentSince: null,
    });
    expect(rowOf(seen, away.user)).toMatchObject({ left: 1 });
    expect(rowOf(seen, away.user)?.awaySince).not.toBeNull();
    expect(rowOf(seen, asking!.user)?.waitsSince).not.toBeNull();
    expect(rowOf(seen, silent!.user)?.silentSince).toBeInstanceOf(Date);
    expect(rowOf(seen, online!.user)?.stand).toBe("online");
    expect(JSON.stringify(seen)).not.toMatch(/"total"|"marks"|"drawn"/);

    // A mentor sees the own students, not the one of a colleague.
    const own = await mentor.papers.room({ testId: test.id });
    expect(own.rows).toHaveLength(6);
    expect(rowOf(own, room.classmate)).toBeUndefined();
    expect(own.counts.notStarted).toBe(0);
  });

  it("sends only what is new", async () => {
    const test = await createTest(room);
    const { sittingId } = await enter(test.id);
    const first = await teacher.papers.room({ testId: test.id });
    expect(first.isComplete).toBe(true);
    const all = first.rows.length;
    expect(all).toBeGreaterThan(1);

    await later();
    const second = await teacher.papers.room({
      testId: test.id,
      since: first.mark,
    });
    expect(second).toMatchObject({ isComplete: false, rows: [] });
    expect(second.counts).toEqual(first.counts);

    await say(sittingId, { answers: { "1": [0] } });
    await later();
    const third = await teacher.papers.room({
      testId: test.id,
      since: second.mark,
    });
    expect(third.rows.map(({ username }) => username)).toEqual([
      room.student.username,
    ]);
    // Somebody who comes back later gets everything that was missed.
    expect(
      (await teacher.papers.room({ testId: test.id, since: first.mark })).rows,
    ).toHaveLength(1);
    const unknown = await teacher.papers.room({
      testId: test.id,
      since: "another-server:4",
    });
    expect(unknown).toMatchObject({ isComplete: true });
    expect(unknown.rows).toHaveLength(all);
  });

  it("gives more time to one student, before and after the start", async () => {
    const test = await createTest(room);
    const testId = test.id;
    await teacher.papers.giveTime({
      testId,
      username: room.classmate.username,
      minutes: 10,
    });
    const other = await enter(testId, classmate);
    expect(
      Math.round((other.endsAt.getTime() - other.now.getTime()) / MINUTE),
    ).toBe(40);

    const { sittingId, endsAt } = await enter(testId);
    await teacher.papers.giveTime({
      testId,
      username: room.student.username,
      minutes: 5,
    });
    expect(await say(sittingId)).toMatchObject({
      state: "SAVED",
      endsAt: new Date(endsAt.getTime() + 5 * MINUTE),
    });
    const { sitting } = await stored(sittingId);
    expect(sitting.extraMinutes).toBe(5);
    expect(sitting.log[1]).toMatchObject({
      kind: "moreTime",
      minutes: 5,
      by: room.instructor.name,
    });
  });

  it("gives more time to everybody", async () => {
    const test = await createTest(room, { closesAt: fromNow(30) });
    const testId = test.id;
    const { sittingId, endsAt } = await enter(testId);
    await teacher.papers.giveTime({ testId, minutes: 10 });
    const row = await stored(sittingId);
    expect(row.editTime).toEqual(new Date(endsAt.getTime() + 10 * MINUTE));
    const { minutes } = await classmate.papers.front({ testId });
    expect(minutes).toBe(40);

    // Saving the test again afterwards must not move anybody.
    const { id, title, courseId, opensAt, closesAt, paper } =
      await teacher.papers.getTest({ testId });
    await teacher.papers.saveTest({
      testId: id,
      title,
      courseId,
      opensAt,
      closesAt,
      minutes,
      paper,
    });
    expect((await stored(sittingId)).editTime.getTime()).toBeCloseTo(
      row.editTime.getTime(),
      -2,
    );
  });

  it("lets somebody go on with another device", async () => {
    const test = await createTest(room, {
      watch: { ...EMPTY_PAPER.watch, oneDevice: true },
    });
    const testId = test.id;
    const { sittingId, endsAt } = await enter(testId);
    await say(sittingId, { answers: { "1": [1] } });
    await student.papers.enter({ testId, seat: seat("b") });
    await teacher.papers.letIn({
      testId,
      username: room.student.username,
      minutes: 0,
    });
    const again = await enter(testId, student, "b");
    expect(again).toMatchObject({ answers: { "1": [1] }, endsAt });
    expect(await say(sittingId, {}, student, "a")).toEqual({
      state: "ELSEWHERE",
    });
    const { sitting } = await stored(sittingId);
    expect(kindsOf(sitting)).toEqual([
      "started",
      "waitsForTeacher",
      "letIn",
      "reopened",
    ]);
    expect(sitting.waitsSince).toBeNull();
  });

  it("lets somebody back in after the end, with what was written offline", async () => {
    const test = await createTest(room);
    const testId = test.id;
    const username = room.student.username;
    const { sittingId } = await enter(testId);
    await letTimeRunOut(sittingId);
    expect(await say(sittingId, { answers: { "1": [0] } })).toMatchObject({
      state: "HANDED_IN",
    });
    await expectError(
      teacher.papers.giveTime({ testId, username, minutes: 5 }),
      "CONFLICT",
    );
    await expectError(
      teacher.papers.letIn({ testId, username, minutes: 0 }),
      "CONFLICT",
    );

    await teacher.papers.letIn({ testId, username, minutes: 7 });
    const again = await enter(testId);
    expect(
      Math.round((again.endsAt.getTime() - again.now.getTime()) / MINUTE),
    ).toBe(7);
    expect(await say(sittingId, { answers: { "1": [0] } })).toMatchObject({
      state: "SAVED",
    });
    const { sitting, data } = await stored(sittingId);
    expect(sitting.marks).toBeUndefined();
    expect(data).toMatchObject({ answers: { "1": [0] } });
  });

  it("takes no time from somebody who handed in by mistake", async () => {
    const test = await createTest(room);
    const testId = test.id;
    const { username } = room.student;
    const { sittingId, endsAt } = await enter(testId);
    const handIn = () =>
      student.papers.handIn({ sittingId, tab: seat("a").tab, changes: {} });
    await handIn();
    const seen = await teacher.papers.room({ testId });
    expect(rowOf(seen, room.student)).toMatchObject({
      stand: "handedIn",
      ownEnd: endsAt,
    });
    await mentor.papers.letIn({ testId, username, minutes: 5 });
    expect((await enter(testId)).endsAt).toEqual(endsAt);
    expect(kindsOf((await stored(sittingId)).sitting)).toEqual([
      "started",
      "handedIn",
      "letIn",
      "reopened",
    ]);

    // After the teacher has ended it only the minutes count.
    await teacher.papers.end({ testId, username });
    await teacher.papers.letIn({ testId, username, minutes: 5 });
    const again = await enter(testId);
    expect(
      Math.round((again.endsAt.getTime() - again.now.getTime()) / MINUTE),
    ).toBe(5);
  });

  it("writes to everybody and ends the test", async () => {
    const test = await createTest(room);
    const testId = test.id;
    const first = await enter(testId);
    await enter(testId, classmate);
    await teacher.papers.tell({ testId, text: "Question 3: read n as m" });
    expect(await say(first.sittingId)).toMatchObject({
      messages: [{ text: "Question 3: read n as m" }],
    });

    expect(
      await teacher.papers.end({ testId, username: room.student.username }),
    ).toEqual({ ended: 1 });
    expect(await say(first.sittingId)).toMatchObject({
      state: "HANDED_IN",
      handedIn: { by: "teacher", teacher: room.instructor.name },
    });
    const { sitting } = await stored(first.sittingId);
    expect(sitting.log[sitting.log.length - 1]).toMatchObject({
      kind: "ended",
      by: room.instructor.name,
    });
    expect(sitting.marks).toBeDefined();

    expect(await teacher.papers.end({ testId })).toEqual({ ended: 1 });
    const late = await createUser(room.organization);
    await enroll(late, room.course);
    const lateApi = await as(late);
    expect(await lateApi.papers.enter({ testId, seat: seat("a") })).toEqual({
      state: "MISSED",
    });
  });

  it("is closed to everybody else", async () => {
    const test = await createTest(room);
    const testId = test.id;
    const draft = await createTest(room, { opensAt: null });
    const elsewhere = await createClassroom();
    await enter(testId);
    const username = room.student.username;
    const calls = (api: Api) => [
      api.papers.room({ testId }),
      api.papers.studentRecord({ testId, username }),
      api.papers.giveTime({ testId, username, minutes: 5 }),
      api.papers.letIn({ testId, username, minutes: 5 }),
      api.papers.end({ testId, username }),
      api.papers.tell({ testId, text: "Hello" }),
    ];
    for (const person of [room.student, elsewhere.instructor, elsewhere.mentor])
      await Promise.all(calls(await as(person)).map(expectDenied));

    const colleague = await as(room.otherMentor);
    await expectDenied(colleague.papers.studentRecord({ testId, username }));
    await expectDenied(
      colleague.papers.giveTime({ testId, username, minutes: 5 }),
    );
    await expectDenied(colleague.papers.end({ testId, username }));
    await expectDenied(
      colleague.papers.letIn({ testId, username, minutes: 5 }),
    );
    // A mentor helps the own students, but does nothing for everybody.
    await expectDenied(mentor.papers.giveTime({ testId, minutes: 5 }));
    await expectDenied(mentor.papers.end({ testId }));
    await expectDenied(mentor.papers.tell({ testId, text: "Hello" }));
    await mentor.papers.letIn({ testId, username, minutes: 0 });
    await mentor.papers.giveTime({ testId, username, minutes: 5 });
    await mentor.papers.end({ testId, username });
    await mentor.papers.letIn({ testId, username, minutes: 5 });
    await expectDenied(mentor.papers.room({ testId: draft.id }));

    const record = await mentor.papers.studentRecord({ testId, username });
    expect(record?.record).toMatchObject([
      { kind: "started" },
      { kind: "letIn", by: room.mentor.name },
      { kind: "moreTime", minutes: 5, by: room.mentor.name },
      { kind: "ended", by: room.mentor.name },
      { kind: "letIn", by: room.mentor.name },
      { kind: "moreTime", minutes: 5, by: room.mentor.name },
    ]);
  });
});
