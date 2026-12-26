import { beforeAll, describe, expect, it } from "vitest";

import type { OpenPaper } from "@tutly/api/lib/papers/write";
import { closeAndMark } from "@tutly/api/lib/papers/mark";
import { db } from "@tutly/db";
import { EMPTY_PAPER } from "@tutly/utils/papers";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied, expectError } from "./harness/expect";
import { createClassroom, createUser, enroll } from "./harness/factories";
import {
  createPaper,
  createTest,
  fromNow,
  kindsOf,
  letTimeRunOut,
  MINUTE,
  paperOf,
  seat,
  SECRET,
  stored,
} from "./harness/papers";
import { as } from "./harness/session";

describe("writing a test", () => {
  let room: Classroom;
  let api: Api;
  let classmate: Api;
  let teacher: Api;

  beforeAll(async () => {
    room = await createClassroom();
    [api, classmate, teacher] = await Promise.all([
      as(room.student),
      as(room.classmate),
      as(room.instructor),
    ]);
  });

  const start = async (testId: string, who = api, at = "a") =>
    paperOf(await who.papers.enter({ testId, seat: seat(at) }));

  const save = (
    sittingId: string,
    changes: Parameters<Api["papers"]["save"]>[0]["changes"],
    at = "a",
    who = api,
  ) => who.papers.save({ sittingId, tab: seat(at).tab, changes });

  const handIn = (sittingId: string, at = "a", who = api) =>
    who.papers.handIn({ sittingId, tab: seat(at).tab, changes: {} });

  const newStudent = async (): Promise<{ user: TestUser; api: Api }> => {
    const user = await createUser(room.organization);
    await enroll(user, room.course, room.mentor);
    return { user, api: await as(user) };
  };

  it("sends the questions, and nothing that says what is right", async () => {
    const test = await createTest(room, {
      kinds: ["one", "several", "blanks", "match", "output", "text"],
    });
    const paper = await start(test.id);
    const sent = JSON.stringify([
      paper,
      await api.papers.front({ testId: test.id }),
    ]);
    expect(sent).not.toContain(SECRET);
    expect(sent).not.toContain("secret-");
    expect(sent).not.toContain("question-");
    expect(sent).not.toContain("item-");
    expect(paper.questions.map(({ number }) => number)).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
    const find = (kind: string) =>
      paper.questions.find((question) => question.kind === kind);
    expect(find("SINGLE_CHOICE")?.options?.sort()).toEqual([
      "also wrong",
      "right",
      "wrong",
    ]);
    expect(find("BLANKS")).toMatchObject({ blanks: 2, points: 50 });
    expect(find("MATCH")?.left).toEqual(["one", "two"]);
  });

  it("marks what was written, in the order this student saw", async () => {
    const test = await createTest(room, {
      kinds: ["one", "several", "blanks", "match", "output"],
      severalRight: "share",
    });
    const paper = await start(test.id);
    const answers = Object.fromEntries(
      paper.questions.map(({ number, kind, options = [], left, right }) => {
        const places = (...texts: string[]) =>
          texts.map((text) => options.indexOf(text));
        const answer = {
          SINGLE_CHOICE: places("right"),
          MULTIPLE_CHOICE: places("right too"),
          BLANKS: ["LAST ", "second"],
          MATCH: left?.map((word) =>
            right!.indexOf({ one: "eins", two: "zwei" }[word]!),
          ),
          OUTPUT: "42\n",
          TEXT: "",
          EXERCISE: "",
        }[kind]!;
        return [String(number), answer];
      }),
    );
    await save(paper.sittingId, { answers, later: [2] });
    expect(await handIn(paper.sittingId)).toMatchObject({
      state: "HANDED_IN",
      handedIn: { by: "student", answered: 5, questions: 5 },
    });

    const { sitting, status } = await stored(paper.sittingId);
    expect(status).toBe("SUBMITTED");
    expect(sitting.marks).toMatchObject({ total: 200, max: 250 });
    const byKind = Object.fromEntries(
      paper.questions.map(({ kind, number }) => [
        kind,
        sitting.marks?.points[number - 1],
      ]),
    );
    expect(byKind).toEqual({
      SINGLE_CHOICE: 50,
      MULTIPLE_CHOICE: 25,
      BLANKS: 25,
      MATCH: 50,
      OUTPUT: 50,
    });
  });

  it("shows no marks anywhere before the teacher releases them", async () => {
    const test = await createTest(room);
    const paper = await start(test.id);
    await handIn(paper.sittingId);
    const front = await api.papers.front({ testId: test.id });
    expect(front.stage).toBe("handedIn");
    expect(JSON.stringify(front)).not.toMatch(/"total"|"points"/);
    expect(
      await db.point.count({ where: { submissionId: paper.sittingId } }),
    ).toBe(0);
  });

  it("gives each student own time, never beyond the end, plus extra time", async () => {
    const extra = await newStudent();
    const test = await createTest(room, {
      closesAt: fromNow(20),
      minutes: 30,
      needs: { [extra.user.username]: { extraMinutes: 15 } },
    });
    const minutesLeft = (paper: OpenPaper) =>
      Math.round((paper.endsAt.getTime() - paper.now.getTime()) / MINUTE);
    expect(minutesLeft(await start(test.id))).toBe(20);
    expect(minutesLeft(await start(test.id, extra.api))).toBe(35);
    const front = await extra.api.papers.front({ testId: test.id });
    expect(front.minutes).toBe(45);
    // Closes in 20 minutes: too late for all of the 30. With 15 minutes extra it ends later.
    expect(front.fullTimeUntil < front.now).toBe(true);
    expect(front.latestEnd.getTime() - front.closesAt.getTime()).toBe(
      15 * MINUTE,
    );
  });

  it("goes on after a crash with the same questions, answers and end", async () => {
    const test = await createTest(room);
    const first = await start(test.id);
    await save(first.sittingId, {
      answers: { "1": [0], "2": ["last", ""] },
      later: [3],
    });
    await save(first.sittingId, { answers: { "1": null } });

    const again = await start(test.id, api, "b");
    expect(again).toMatchObject({
      sittingId: first.sittingId,
      endsAt: first.endsAt,
      questions: first.questions,
      answers: { "1": null, "2": ["last", ""] },
      later: [3],
    });
    // The window left behind can no longer change anything.
    expect(await save(first.sittingId, { answers: { "2": [] } }, "a")).toEqual({
      state: "ELSEWHERE",
    });
    expect(await handIn(first.sittingId, "a")).toEqual({ state: "ELSEWHERE" });
    expect(await save(first.sittingId, {}, "b")).toMatchObject({
      state: "SAVED",
    });
    const { sitting, data } = await stored(first.sittingId);
    expect(kindsOf(sitting)).toEqual(["started", "otherDevice"]);
    expect(data).toMatchObject({ answers: { "2": ["last", ""] } });
  });

  it("refuses answers after the end and hands in what was there", async () => {
    const test = await createTest(room);
    const { sittingId } = await start(test.id);
    await save(sittingId, { answers: { "1": [1] } });
    await letTimeRunOut(sittingId);

    expect(await save(sittingId, { answers: { "1": [2] } })).toMatchObject({
      state: "HANDED_IN",
      handedIn: { by: "time", answered: 1, questions: 3 },
    });
    const { sitting, data, status, editTime, submissionDate } =
      await stored(sittingId);
    expect(status).toBe("SUBMITTED");
    expect(submissionDate).toEqual(editTime);
    expect(data).toMatchObject({ answers: { "1": [1] } });
    expect(sitting.marks).toBeDefined();
    expect(sitting.log.at(-1)?.kind).toBe("timeOver");
    expect(
      await api.papers.enter({ testId: test.id, seat: seat("a") }),
    ).toEqual({ state: "HANDED_IN" });
  });

  it("lets the last answer in that was on its way", async () => {
    const test = await createTest(room);
    const { sittingId } = await start(test.id);
    await db.submission.update({
      where: { id: sittingId },
      data: { editTime: new Date(Date.now() - 4_000) },
    });
    expect(await save(sittingId, { answers: { "1": [1] } })).toMatchObject({
      state: "SAVED",
    });
  });

  it("says that the time was over when the page hands in by itself", async () => {
    const test = await createTest(room);
    const { sittingId } = await start(test.id);
    const { tab } = seat("a");
    await db.submission.update({
      where: { id: sittingId },
      data: { editTime: new Date(Date.now() + 1_000) },
    });
    await expect(
      api.papers.handIn({ sittingId, tab, changes: {}, isTimeOver: true }),
    ).resolves.toMatchObject({ handedIn: { by: "time" } });
  });

  it("does not believe a page that says so before the end", async () => {
    const test = await createTest(room);
    const { sittingId, endsAt } = await start(test.id);
    const { tab } = seat("a");
    const changes = { answers: { "1": [1] } };
    expect(
      await api.papers.handIn({ sittingId, tab, changes, isTimeOver: true }),
    ).toMatchObject({ state: "SAVED", endsAt });
    const { sitting, status, data } = await stored(sittingId);
    expect(status).toBe("IN_PROGRESS");
    expect(kindsOf(sitting)).toEqual(["started"]);
    expect(data).toMatchObject({ answers: { "1": [1] } });
  });

  it("hands in for a student who is gone, once", async () => {
    const test = await createTest(room);
    const { sittingId } = await start(test.id);
    expect(await closeAndMark(db, { testId: test.id })).toBe(0);
    await letTimeRunOut(sittingId);
    expect(await closeAndMark(db)).toBeGreaterThanOrEqual(1);
    expect(await closeAndMark(db, { testId: test.id })).toBe(0);
    const { sitting } = await stored(sittingId);
    expect(kindsOf(sitting)).toEqual(["started", "timeOver"]);
    expect(sitting.marks?.total).toBe(0);
  });

  it("starts once, whatever is clicked twice", async () => {
    const student = await newStudent();
    const test = await createTest(room);
    const entered = await Promise.all(
      [1, 2, 3, 4].map(() =>
        student.api.papers.enter({ testId: test.id, seat: seat("a") }),
      ),
    );
    const ids = entered.map((result) => paperOf(result).sittingId);
    expect(new Set(ids).size).toBe(1);
    expect(
      await db.submission.count({ where: { attachmentId: test.id } }),
    ).toBe(1);
    const { sitting } = await stored(ids[0]!);
    expect(kindsOf(sitting)).toEqual(["started"]);
    // A new load of the page is something else.
    await student.api.papers.enter({
      testId: test.id,
      seat: { ...seat("a"), tab: seat("c").tab },
    });
    expect(kindsOf((await stored(ids[0]!)).sitting)).toEqual([
      "started",
      "reopened",
    ]);
  });

  it("keeps every answer when many arrive together", async () => {
    const test = await createTest(room, {
      kinds: ["one", "blanks", "match", "output", "text", "several"],
    });
    const { sittingId } = await start(test.id);
    await Promise.all(
      [1, 2, 3, 4, 5, 6].map((number) =>
        save(sittingId, {
          answers: { [number]: `answer ${number}` },
          events: [{ kind: "paste", length: number }],
        }),
      ),
    );
    const { data, sitting } = await stored(sittingId);
    expect(Object.keys((data as { answers: object }).answers).sort()).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
    ]);
    expect(sitting.log).toHaveLength(7);
  });

  describe("what is recorded", () => {
    it("writes down leaving and pasting, and shows it to the student", async () => {
      const test = await createTest(room);
      const { sittingId, watch } = await start(test.id);
      expect(watch).toEqual({
        leaving: true,
        fullScreen: false,
        noPaste: false,
        oneDevice: false,
      });
      await save(sittingId, { events: [{ kind: "left" }] });
      await save(sittingId, {
        events: [
          { kind: "returned", seconds: 12 },
          { kind: "paste", length: 212, question: 2 },
        ],
      });
      await handIn(sittingId);
      const { sitting } = await stored(sittingId);
      expect(sitting.left).toBe(1);
      const front = await api.papers.front({ testId: test.id });
      expect(front.record).toMatchObject([
        { kind: "started" },
        { kind: "left" },
        { kind: "returned", seconds: 12 },
        { kind: "paste", length: 212, question: 2 },
        { kind: "handedIn" },
      ]);
      expect(front.recordDays).toBe(90);
    });

    it("leaves out window changes for somebody who needs it", async () => {
      const student = await newStudent();
      const test = await createTest(room, {
        needs: { [student.user.username]: { ignoreLeaving: true } },
      });
      const { sittingId, watch } = await start(test.id, student.api);
      expect(watch.leaving).toBe(false);
      await save(
        sittingId,
        { events: [{ kind: "left" }, { kind: "paste", length: 9 }] },
        "a",
        student.api,
      );
      const { sitting } = await stored(sittingId);
      expect(kindsOf(sitting)).toEqual(["started", "paste"]);
      expect(sitting.left).toBe(0);
    });

    it("stops growing, but keeps saving", async () => {
      const test = await createTest(room);
      const { sittingId } = await start(test.id);
      const events = Array.from({ length: 50 }, () => ({
        kind: "left" as const,
      }));
      for (let i = 0; i < 9; i++) await save(sittingId, { events });
      expect(
        await save(sittingId, { answers: { "1": [0] }, events }),
      ).toMatchObject({ state: "SAVED" });
      const { sitting, data } = await stored(sittingId);
      expect(sitting.log.length).toBeLessThanOrEqual(450);
      expect(sitting.left).toBe(500);
      expect(data).toMatchObject({ answers: { "1": [0] } });
    });
  });

  describe("one device and one network", () => {
    it("asks for the teacher on another device, and writes it down once", async () => {
      const test = await createTest(room, {
        watch: { ...EMPTY_PAPER.watch, oneDevice: true },
      });
      const { sittingId } = await start(test.id);
      for (let i = 0; i < 3; i++)
        expect(
          await api.papers.enter({ testId: test.id, seat: seat("b") }),
        ).toEqual({ state: "WAITS_FOR_TEACHER" });
      const { sitting } = await stored(sittingId);
      expect(kindsOf(sitting)).toEqual(["started", "waitsForTeacher"]);
      expect(await save(sittingId, {})).toMatchObject({ state: "SAVED" });
      // The same device in a new window is fine.
      await api.papers.enter({
        testId: test.id,
        seat: { ...seat("a"), tab: seat("c").tab },
      });
      expect(await save(sittingId, {}, "c")).toMatchObject({ state: "SAVED" });
    });

    it("only opens in the network of the college", async () => {
      const test = await createTest(room, {
        watch: { ...EMPTY_PAPER.watch, networks: ["10.4.0.0/16"] },
      });
      expect(
        await api.papers.enter({ testId: test.id, seat: seat("a") }),
      ).toEqual({ state: "OTHER_NETWORK" });
      const { isInNetwork } = await api.papers.front({ testId: test.id });
      expect(isInNetwork).toBe(false);
      expect(
        await db.submission.count({ where: { attachmentId: test.id } }),
      ).toBe(0);
    });
  });

  describe("who may see a test", () => {
    it("opens and closes on time", async () => {
      const soon = await createTest(room, {
        opensAt: fromNow(10),
        closesAt: fromNow(60),
      });
      expect(
        await api.papers.enter({ testId: soon.id, seat: seat("a") }),
      ).toEqual({ state: "SOON" });
      const front = await api.papers.front({ testId: soon.id });
      expect(front).toMatchObject({ stage: "soon", questions: 3, marks: 150 });

      const past = await createTest(room, {
        opensAt: fromNow(-60),
        closesAt: fromNow(-1),
      });
      expect(
        await api.papers.enter({ testId: past.id, seat: seat("a") }),
      ).toEqual({ state: "MISSED" });
    });

    it("hides drafts, tests of other courses and tests for others", async () => {
      const outsider = await as(room.outsider);
      const test = await createTest(room);
      const draft = await createTest(room, { opensAt: null });
      const second = await createTest(room, {
        only: [room.classmate.username],
      });
      const attempts: [Api, string][] = [
        [outsider, test.id],
        [api, draft.id],
        [api, second.id],
        [teacher, test.id],
        [await as(room.mentor), test.id],
      ];
      for (const [who, testId] of attempts) {
        await expectDenied(who.papers.front({ testId }));
        await expectDenied(who.papers.enter({ testId, seat: seat("a") }));
      }
      expect((await start(second.id, classmate)).questions).toHaveLength(3);
    });

    it("never lets one student write for another", async () => {
      const test = await createTest(room);
      const { sittingId } = await start(test.id);
      await expectDenied(
        save(sittingId, { answers: { "1": [0] } }, "a", classmate),
      );
      await expectDenied(handIn(sittingId, "a", classmate));
    });
  });
});

describe("setting up a test", () => {
  let room: Classroom;
  let teacher: Api;
  let student: Api;

  beforeAll(async () => {
    room = await createClassroom();
    [teacher, student] = await Promise.all([
      as(room.instructor),
      as(room.student),
    ]);
  });

  const inputFor = async () => ({
    courseId: room.course.id,
    title: "Unit test 1",
    opensAt: null as Date | null,
    closesAt: null as Date | null,
    minutes: 30,
    paper: await createPaper(room),
  });

  it("starts as a draft and is planned later", async () => {
    const input = await inputFor();
    const wantedAt = fromNow(60).toISOString();
    const { id } = await teacher.papers.saveTest({
      ...input,
      paper: { ...input.paper, wantedAt },
    });
    await expectDenied(student.papers.front({ testId: id }));
    const draft = await teacher.papers.getTest({ testId: id });
    expect(draft).toMatchObject({ opensAt: null, paper: { wantedAt } });
    const [first] = draft.paper.parts[0]!.items;
    expect(draft.sources[first!.question!]).toEqual({
      kind: "SINGLE_CHOICE",
      text: "Which one is right?",
    });

    const planned = { ...input, testId: id, opensAt: fromNow(-1) };
    await expectError(teacher.papers.saveTest(planned), "BAD_REQUEST");
    await teacher.papers.saveTest({ ...planned, closesAt: fromNow(60) });
    expect((await student.papers.front({ testId: id })).stage).toBe("open");
    expect(await teacher.papers.getTest({ testId: id })).toMatchObject({
      questions: 3,
      marks: 150,
      problems: [],
      started: 0,
    });
  });

  it("knows the students of the course", async () => {
    const input = { courseId: room.course.id };
    const { students } = await teacher.papers.around(input);
    expect(students.map(({ username }) => username)).toContain(
      room.student.username,
    );
    expect(students.map(({ username }) => username)).not.toContain(
      room.mentor.username,
    );
    const elsewhere = await createClassroom();
    const stranger = await as(elsewhere.instructor);
    await expectDenied(stranger.papers.around(input));
  });

  it("does not plan a test that cannot work", async () => {
    const input = {
      ...(await inputFor()),
      opensAt: fromNow(0),
      closesAt: fromNow(20),
    };
    await expect(teacher.papers.saveTest(input)).rejects.toThrow(
      "shorter time than students need",
    );
    await expect(
      teacher.papers.saveTest({
        ...input,
        minutes: 10,
        paper: { ...input.paper, parts: [] },
      }),
    ).rejects.toThrow("no questions yet");
  });

  it("keeps the questions once somebody has started, and moves the end", async () => {
    const input = {
      ...(await inputFor()),
      opensAt: fromNow(-1),
      closesAt: fromNow(60),
    };
    const { id } = await teacher.papers.saveTest(input);
    const entered = await student.papers.enter({ testId: id, seat: seat("a") });
    const { sittingId, now } = paperOf(entered);

    const other = await createPaper(room, { kinds: ["one"] });
    await expectError(
      teacher.papers.saveTest({ ...input, testId: id, paper: other }),
      "CONFLICT",
    );
    await expectError(
      teacher.papers.saveTest({ ...input, testId: id, opensAt: null }),
      "CONFLICT",
    );
    await expectError(teacher.papers.deleteTest({ testId: id }), "CONFLICT");

    await teacher.papers.saveTest({ ...input, testId: id, minutes: 45 });
    const { editTime } = await stored(sittingId);
    expect(Math.round((editTime.getTime() - now.getTime()) / MINUTE)).toBe(45);
  });

  it("is only for those who manage the course", async () => {
    const input = await inputFor();
    const elsewhere = await createClassroom();
    const { id } = await teacher.papers.saveTest(input);
    for (const user of [
      room.student,
      room.mentor,
      elsewhere.instructor,
      elsewhere.student,
    ]) {
      const other = await as(user);
      await expectDenied(other.papers.saveTest(input));
      await expectDenied(other.papers.saveTest({ ...input, testId: id }));
      await expectDenied(other.papers.getTest({ testId: id }));
      await expectDenied(other.papers.deleteTest({ testId: id }));
    }
  });

  it("takes only questions of the own college", async () => {
    const input = await inputFor();
    const elsewhere = await createClassroom();
    const paper = await createPaper(elsewhere);
    await expectError(
      teacher.papers.saveTest({ ...input, paper }),
      "BAD_REQUEST",
    );
  });
});
