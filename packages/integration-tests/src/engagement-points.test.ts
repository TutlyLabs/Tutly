import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  BackfillCursor,
  BackfillOptions,
} from "@tutly/api/lib/engagement/backfill";
import { runBackfill } from "@tutly/api/lib/engagement/backfill";
import { settleRecent } from "@tutly/api/lib/engagement/look-back";
import { db } from "@tutly/db";
import { daysOfWeek, weekTarget } from "@tutly/utils/engagement";

import type { Person, World } from "./harness/engagement";
import { createWorld, ist } from "./harness/engagement";
import { useFeatureSwitches } from "./harness/feature-switches";

const MONDAY = "2026-12-14";
const TUESDAY = "2026-12-15";
const WEDNESDAY = "2026-12-16";
const SUNDAY = "2026-12-20";
const NEXT_MONDAY = "2026-12-21";

useFeatureSwitches("shared");

describe("points against a real database", () => {
  let world: World;

  /** Moves the server's clock; timers keep running. */
  const clock = (at: Date) => vi.setSystemTime(at);

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: ist(WEDNESDAY) });
    world = await createWorld();
    await world.switchOn(["engagement.points", "engagement.comeback"], {
      courseId: world.courseId,
    });
  });
  afterEach(() => vi.useRealTimers());

  const attendanceAct = (classId: string, usernames?: string[]) => ({
    type: "attendance.changed" as const,
    classId,
    usernames,
  });

  describe("attendance", () => {
    it("pays once, however often the act arrives", async () => {
      const student = await world.addStudent();
      const cls = await world.addClass(ist(MONDAY, "18:00"));
      await world.attend(student, cls.id);
      await Promise.all(
        Array.from({ length: 8 }, () =>
          world.act(attendanceAct(cls.id), ist(WEDNESDAY)),
        ),
      );
      await world.act(attendanceAct(cls.id), ist(TUESDAY));
      expect(await world.awards(student)).toEqual([
        `${MONDAY} CLASS_ATTENDED 10`,
      ]);
    });

    it("counts for the day of the class, not the day of the upload", async () => {
      const student = await world.addStudent();
      // 00:30 on Tuesday in India is still Monday in UTC.
      const cls = await world.addClass(ist(TUESDAY, "00:30"));
      await world.attend(student, cls.id);
      await world.act(attendanceAct(cls.id), ist(WEDNESDAY));
      expect(await world.activeDays(student)).toEqual([
        `${TUESDAY} CLASS_ATTENDED`,
      ]);
      expect(await world.awards(student)).toEqual([
        `${TUESDAY} CLASS_ATTENDED 10`,
      ]);
    });

    it("takes a corrected record back from the day that had it", async () => {
      const student = await world.addStudent();
      const other = await world.addStudent();
      const cls = await world.addClass(ist(MONDAY, "18:00"));
      await world.attend(student, cls.id);
      await world.attend(other, cls.id);
      await world.act(attendanceAct(cls.id), ist(WEDNESDAY));

      clock(ist(NEXT_MONDAY, "10:00"));
      await db.attendance.deleteMany({
        where: { classId: cls.id, username: student.username },
      });
      await world.act(
        attendanceAct(cls.id, [student.username]),
        ist(NEXT_MONDAY, "10:00"),
      );
      expect(await world.awards(student)).toEqual([
        `${MONDAY} CLASS_ATTENDED 10`,
        `${MONDAY} CLASS_ATTENDED -10`,
      ]);
      expect(await world.activeDays(student)).toEqual([]);

      await world.attend(student, cls.id);
      await world.act(attendanceAct(cls.id), ist(NEXT_MONDAY, "11:00"));
      expect(await world.awards(student)).toHaveLength(3);
      expect(await world.awards(other)).toHaveLength(1);
    });

    it("finds students who left the course", async () => {
      const student = await world.addStudent();
      const cls = await world.addClass(ist(MONDAY));
      await world.attend(student, cls.id);
      await world.act(attendanceAct(cls.id), ist(WEDNESDAY));
      await db.attendance.deleteMany({ where: { classId: cls.id } });
      await db.enrolledUsers.deleteMany({
        where: { username: student.username },
      });
      await world.act(attendanceAct(cls.id), ist(WEDNESDAY));
      expect(await world.awards(student)).toHaveLength(2);
    });

    it("keeps a day that has another reason to be active", async () => {
      const student = await world.addStudent();
      const [first, second] = [
        await world.addClass(ist(MONDAY, "09:00")),
        await world.addClass(ist(MONDAY, "18:00")),
      ];
      for (const cls of [first, second]) {
        await world.attend(student, cls.id);
        await world.act(attendanceAct(cls.id), ist(WEDNESDAY));
      }
      await world.attend(student, first.id, false);
      await world.act(attendanceAct(first.id), ist(WEDNESDAY));
      expect(await world.activeDays(student)).toEqual([
        `${MONDAY} CLASS_ATTENDED`,
      ]);
    });
  });

  describe("study time", () => {
    const at = (day: string, minutes: number) =>
      new Date(ist(day, "10:00").getTime() + minutes * 60_000);

    /** One report a minute, as the page sends them. */
    const open = async (
      student: { id: string },
      classId: string,
      day: string,
      from: number,
      to: number,
    ) => {
      for (let minute = from; minute <= to; minute++) {
        clock(at(day, minute));
        await world.act(
          { type: "class.open", userId: student.id, classId },
          at(day, minute),
        );
      }
    };
    /** As if the reports of the first `minutes` had already come in. */
    const seed = async (
      student: { id: string },
      day: string,
      minutes: number,
      cls: { videoId: string },
    ) => {
      const seconds = minutes * 60;
      const last = at(day, minutes);
      const where = { userId: student.id, day };
      await db.studyDay.upsert({
        where: { userId_day: where },
        create: { ...where, openSec: seconds, lastOpenAt: last },
        update: { openSec: { increment: seconds }, lastOpenAt: last },
      });
      const key = { userId: student.id, videoId: cls.videoId };
      await db.videoProgress.upsert({
        where: { userId_videoId: key },
        create: { ...key, positionSec: 0, openSec: seconds },
        update: { openSec: { increment: seconds } },
      });
    };
    const write = async (
      student: { id: string },
      classId: string | undefined,
      day: string,
      minute: number,
      changed = 200,
    ) => {
      clock(at(day, minute));
      await world.act(
        {
          type: "work.saved",
          userId: student.id,
          courseId: world.courseId,
          classId,
          changed,
        },
        at(day, minute),
      );
    };
    const saveCode = (
      student: { id: string },
      minute: number,
      changed: number,
      day = WEDNESDAY,
    ) => write(student, undefined, day, minute, changed);

    const secondsOf = (student: { id: string }, day: string) =>
      db.studyDay.findUnique({
        where: { userId_day: { userId: student.id, day } },
        select: { writtenSec: true, openSec: true },
      });
    const payOpenClasses = () =>
      world.switchOn(["engagement.classOpenPoints"], {
        courseId: world.courseId,
      });

    it("moves only as fast as the server's clock", async () => {
      const student = await world.addStudent();
      const save = (seconds: number) =>
        world.act(
          {
            type: "work.saved",
            userId: student.id,
            courseId: world.courseId,
            changed: 400,
          },
          new Date(at(WEDNESDAY, 0).getTime() + seconds * 1000),
        );
      const written = async () =>
        (await secondsOf(student, WEDNESDAY))?.writtenSec;
      await save(0);
      expect(await written()).toBe(100);
      await Promise.all(Array.from({ length: 5 }, () => save(30)));
      expect(await written()).toBe(130);
      await save(10);
      expect(await written()).toBe(130);
      await save(3600);
      expect(await written()).toBe(430);
    });

    it("earns on five days a week, but every day counts", async () => {
      const student = await world.addStudent();
      const studyOn = async (day: string) => {
        for (const minute of [0, 6, 12])
          await saveCode(student, minute, 400, day);
      };
      for (const day of daysOfWeek(MONDAY)) await studyOn(day);
      expect(await world.awards(student)).toHaveLength(5);
      expect(await world.activeDays(student)).toHaveLength(7);
      await studyOn(NEXT_MONDAY);
      expect(await world.awards(student)).toHaveLength(6);
    });

    it("counts an open class for the day, but never pays for it alone", async () => {
      await payOpenClasses();
      const student = await world.addStudent();
      const cls = await world.addClass(ist("2026-11-02"));
      await seed(student, WEDNESDAY, 58, cls);
      await open(student, cls.id, WEDNESDAY, 59, 60);
      expect(await secondsOf(student, WEDNESDAY)).toMatchObject({
        openSec: 3600,
      });
      expect(await world.activeDays(student)).toEqual([`${WEDNESDAY} STUDY`]);
      expect(await world.awards(student)).toEqual([]);
      await write(student, cls.id, WEDNESDAY, 61, 20);
      expect(await world.awards(student)).toEqual([]);
      await write(student, cls.id, WEDNESDAY, 65);
      expect(await world.awards(student)).toEqual([`${WEDNESDAY} STUDY 3`]);
    });

    it("earns for one class once, over several short sessions", async () => {
      await payOpenClasses();
      const student = await world.addStudent();
      const cls = await world.addClass(ist("2026-11-02"));
      await seed(student, MONDAY, 10, cls);
      await open(student, cls.id, MONDAY, 11, 11);
      await write(student, cls.id, MONDAY, 12);
      expect(await world.awards(student)).toEqual([]);
      await seed(student, TUESDAY, 8, cls);
      await open(student, cls.id, TUESDAY, 9, 9);
      expect(await world.awards(student)).toEqual([`${TUESDAY} STUDY 3`]);
      for (const day of [WEDNESDAY, "2026-12-17", NEXT_MONDAY]) {
        await seed(student, day, 30, cls);
        await write(student, cls.id, day, 31);
        await open(student, cls.id, day, 31, 31);
      }
      expect(await world.awards(student)).toHaveLength(1);
      // Tuesday had only nine minutes.
      expect(await world.activeDays(student)).toHaveLength(4);
    });

    it("earns nothing for an open class while that is switched off", async () => {
      const student = await world.addStudent();
      const cls = await world.addClass(ist("2026-11-02"));
      await seed(student, WEDNESDAY, 30, cls);
      await write(student, cls.id, WEDNESDAY, 31);
      expect(await world.awards(student)).toEqual([]);
      expect(await world.activeDays(student)).toHaveLength(1);
    });

    it("needs three versions of code, with real changes, for a day", async () => {
      const student = await world.addStudent();
      await saveCode(student, 0, 100);
      await saveCode(student, 6, 100);
      await saveCode(student, 7, 5);
      expect(await secondsOf(student, WEDNESDAY)).toMatchObject({
        writtenSec: 100 + 300 + 15,
      });
      expect(await world.activeDays(student)).toEqual([]);
      await saveCode(student, 60, 100);
      expect(await world.activeDays(student)).toEqual([`${WEDNESDAY} STUDY`]);
      expect(await world.awards(student)).toEqual([`${WEDNESDAY} STUDY 3`]);
    });

    it("counts an open class only with a video of the college", async () => {
      const [uploaded, onYouTube] = [
        await world.addStudent(),
        await world.addStudent(),
      ];
      const videos = [
        [uploaded, "HLS"],
        [onYouTube, "YOUTUBE"],
      ] as const;
      for (const [student, videoType] of videos) {
        const cls = await world.addClass(ist("2026-11-02"), { videoType });
        await open(student, cls.id, WEDNESDAY, 0, 10);
      }
      expect(await world.activeDays(uploaded)).toEqual([`${WEDNESDAY} STUDY`]);
      expect(await world.activeDays(onYouTube)).toEqual([]);
      // Notes beside a YouTube video are still the student's own work.
      const cls = await world.addClass(ist("2026-11-02"), {
        videoType: "YOUTUBE",
      });
      for (const minute of [20, 26, 32])
        await write(onYouTube, cls.id, WEDNESDAY, minute, 700);
      expect(await world.activeDays(onYouTube)).toEqual([`${WEDNESDAY} STUDY`]);
    });

    it("counts a day of tests that the student ran, and pays nothing", async () => {
      const student = await world.addStudent();
      const work = await world.addWork();
      const enrolment = await db.enrolledUsers.findFirstOrThrow({
        where: { username: student.username },
      });
      const { id: submissionId } = await db.submission.create({
        data: { attachmentId: work.id, enrolledUserId: enrolment.id },
      });
      const run = (
        day: string,
        triggeredByUserId: string,
        status: "PASSED" | "FAILED" | "ERROR" = "FAILED",
      ) =>
        db.submissionTestRun.create({
          data: {
            submissionId,
            assignmentId: work.id,
            status,
            triggeredByUserId,
            createdAt: ist(day, "23:30"),
          },
        });
      await run(MONDAY, student.id);
      await run(TUESDAY, world.instructor.id);
      await run(WEDNESDAY, student.id, "ERROR");
      expect(await world.activeDays(student)).toEqual([`${MONDAY} STUDY`]);
      expect(await world.awards(student)).toEqual([]);
    });

    it("counts writing where only the streak is on, and pays nothing", async () => {
      const at = { courseId: world.courseId };
      await world.switchOn(["engagement.points"], at, false);
      await world.switchOn(["engagement.streak"], at);
      const student = await world.addStudent();
      for (const minute of [0, 6, 12, 18]) await saveCode(student, minute, 400);
      expect(await world.activeDays(student)).toEqual([`${WEDNESDAY} STUDY`]);
      expect(await world.awards(student)).toEqual([]);
    });

    it("keeps the days that counted before the rule about videos", async () => {
      const student = await world.addStudent();
      const cls = await world.addClass(ist("2026-11-02"), {
        videoType: "YOUTUBE",
      });
      const before = { userId: student.id, day: MONDAY, openSec: 600 };
      await db.studyDay.create({ data: before });
      await open(student, cls.id, WEDNESDAY, 0, 10);
      expect(await world.activeDays(student)).toEqual([`${MONDAY} STUDY`]);
      expect(await secondsOf(student, MONDAY)).toMatchObject({ openSec: 600 });
      expect(await secondsOf(student, WEDNESDAY)).toBeNull();
    });

    it("stops counting typed text after ten minutes a day", async () => {
      const student = await world.addStudent();
      for (const minute of [0, 6, 12, 18, 24, 30, 36, 42, 48])
        await saveCode(student, minute, 400);
      expect(await secondsOf(student, WEDNESDAY)).toMatchObject({
        writtenSec: 600,
      });
      expect(await world.awards(student)).toEqual([`${WEDNESDAY} STUDY 3`]);
    });

    it("counts notes on a measured video as typed text", async () => {
      const student = await world.addStudent();
      const cls = await world.addClass(ist("2026-11-02"), {
        videoType: "HLS",
      });
      await write(student, cls.id, WEDNESDAY, 0);
      await write(student, cls.id, WEDNESDAY, 5);
      expect(await secondsOf(student, WEDNESDAY)).toMatchObject({
        writtenSec: 200,
      });
      // The row belongs to the player, which has not reported anything yet.
      expect(
        await db.videoProgress.count({ where: { userId: student.id } }),
      ).toBe(0);
    });

    it("counts two open classes, and a gap, only once", async () => {
      const student = await world.addStudent();
      const [first, second] = [
        await world.addClass(ist("2026-11-02")),
        await world.addClass(ist("2026-11-03")),
      ];
      for (let minute = 0; minute <= 10; minute++) {
        await Promise.all([
          open(student, first.id, WEDNESDAY, minute, minute),
          open(student, second.id, WEDNESDAY, minute, minute),
        ]);
      }
      await open(student, first.id, WEDNESDAY, 90, 90);
      expect(await secondsOf(student, WEDNESDAY)).toMatchObject({
        openSec: 600,
      });
      const perClass = await db.videoProgress.aggregate({
        where: { userId: student.id },
        _sum: { openSec: true },
      });
      expect(perClass._sum.openSec).toBe(600);
    });

    it("counts only the day once the video of a class can be measured", async () => {
      await payOpenClasses();
      const student = await world.addStudent();
      const cls = await world.addClass(ist(MONDAY));
      await seed(student, MONDAY, 21, cls);
      await write(student, cls.id, MONDAY, 22);
      expect(await world.awards(student)).toEqual([`${MONDAY} STUDY 3`]);

      await db.video.update({
        where: { id: cls.videoId },
        data: { videoType: "HLS" },
      });
      const before = await db.videoProgress.findFirst({
        where: { userId: student.id },
        select: { openSec: true },
      });
      await open(student, cls.id, TUESDAY, 0, 10);
      expect(await world.activeDays(student)).toContain(`${TUESDAY} STUDY`);
      expect(await world.awards(student)).toHaveLength(1);
      expect(
        await db.videoProgress.findFirst({
          where: { userId: student.id },
          select: { openSec: true },
        }),
      ).toEqual(before);
    });

    it("needs a place in the course", async () => {
      const outsider = await world.addPerson("STUDENT", world.organizationId);
      const cls = await world.addClass(ist("2026-11-02"));
      await open(outsider, cls.id, WEDNESDAY, 0, 3);
      await write(outsider, cls.id, WEDNESDAY, 4);
      expect(await secondsOf(outsider, WEDNESDAY)).toBeNull();
    });

    describe("an ordinary week with one class and one assignment", () => {
      it.each([
        [3, ["class", "assignment", "notes"]],
        [4, ["class", "assignment", "notes", "notes"]],
        [5, ["class", "notes", "assignment", "notes", "notes"]],
      ])("is enough for a pace of %i", async (pace, plan) => {
        const student = await world.addStudent();
        const cls = await world.addClass(ist(MONDAY));
        const days = daysOfWeek(MONDAY);
        for (const [index, activity] of plan.entries()) {
          const day = days[index]!;
          clock(ist(day));
          if (activity === "class") {
            await world.attend(student, cls.id);
            await world.act(attendanceAct(cls.id), ist(day));
          } else if (activity === "assignment") {
            const work = await world.addWork();
            const { id } = await world.submit(student, work.id, ist(day));
            await world.act(
              { type: "submission.submitted", submissionId: id },
              ist(day),
            );
          } else {
            // Ten minutes with the class open and a few lines of notes.
            await seed(student, day, 8, cls);
            await open(student, cls.id, day, 9, 9);
            await write(student, cls.id, day, 10);
          }
        }
        const target = weekTarget(pace, 7);
        expect(await world.activeDays(student)).toHaveLength(target);
      });
    });
  });

  describe("assignments", () => {
    const submitted = (submissionId: string) => ({
      type: "submission.submitted" as const,
      submissionId,
    });
    const marked = (submissionId: string) => ({
      type: "submission.marked" as const,
      submissionId,
    });

    it("pays the first submission, and less once the due day is over in India", async () => {
      const [prompt, late] = [
        await world.addStudent(),
        await world.addStudent(),
      ];
      const work = await world.addWork(new Date(`${MONDAY}T00:00:00Z`));
      const first = await world.submit(prompt, work.id, ist(MONDAY, "23:59"));
      const second = await world.submit(late, work.id, ist(TUESDAY, "00:01"));
      await world.act(submitted(second.id), ist(TUESDAY, "00:01"));
      await world.act(submitted(first.id), ist(MONDAY, "23:59"));
      const again = await world.submit(prompt, work.id, ist(WEDNESDAY));
      await world.act(submitted(again.id), ist(WEDNESDAY));
      expect(await world.awards(prompt)).toEqual([
        `${MONDAY} ASSIGNMENT_SUBMITTED 10`,
      ]);
      expect(await world.awards(late)).toEqual([
        `${TUESDAY} ASSIGNMENT_SUBMITTED 6`,
      ]);
      // One attempt is allowed, so the second one is not another active day.
      expect(await world.activeDays(prompt)).toEqual([
        `${MONDAY} ASSIGNMENT_SUBMITTED`,
      ]);
    });

    it("pays the first five of a day, whatever order the acts arrive in", async () => {
      const [busy, other] = [
        await world.addStudent(),
        await world.addStudent(),
      ];
      const handIn = async (student: Person, day: string, minute: number) => {
        const work = await world.addWork();
        const time = `10:${String(minute).padStart(2, "0")}`;
        const { id } = await world.submit(student, work.id, ist(day, time));
        return { id, workId: work.id };
      };
      const monday = [];
      for (let minute = 0; minute < 7; minute++)
        monday.push(await handIn(busy, MONDAY, minute));
      await Promise.all(
        monday.reverse().map(({ id }) => world.act(submitted(id), ist(MONDAY))),
      );
      expect(await world.awards(busy)).toEqual(
        Array.from({ length: 5 }, () => `${MONDAY} ASSIGNMENT_SUBMITTED 10`),
      );
      const paid = await db.pointEvent.findMany({
        where: { userId: busy.id },
        select: { refId: true },
      });
      expect(new Set(paid.map((row) => row.refId))).toEqual(
        new Set(monday.slice(2).map((one) => one.workId)),
      );

      // The next day, and other students, start from zero.
      const next = await handIn(busy, TUESDAY, 0);
      await world.act(submitted(next.id), ist(TUESDAY));
      expect(await world.awards(busy)).toHaveLength(6);
      const theirs = await handIn(other, MONDAY, 30);
      await world.act(submitted(theirs.id), ist(MONDAY));
      expect(await world.awards(other)).toHaveLength(1);

      // Good marks count for every piece, because a person gave them.
      const beyond = monday[0]!.id;
      await world.mark(beyond, 8);
      await world.act(marked(beyond), ist(TUESDAY));
      expect(await world.awards(busy)).toContain(
        `${WEDNESDAY} ASSIGNMENT_QUALITY 8`,
      );
    });

    it("adds only the difference for better work", async () => {
      const student = await world.addStudent();
      const work = await world.addWork();
      const first = await world.submit(student, work.id, ist(MONDAY));
      await world.mark(first.id, 4);
      await world.act(marked(first.id), ist(TUESDAY));
      const second = await world.submit(student, work.id, ist(TUESDAY));
      await world.mark(second.id, 45, { maxScore: 50 });
      await Promise.all([
        world.act(marked(second.id), ist(WEDNESDAY)),
        world.act(marked(first.id), ist(WEDNESDAY)),
      ]);
      expect(await world.awards(student)).toEqual([
        `${MONDAY} ASSIGNMENT_SUBMITTED 10`,
        `${WEDNESDAY} ASSIGNMENT_QUALITY 4`,
        `${WEDNESDAY} ASSIGNMENT_QUALITY 5`,
      ]);
    });

    it("takes a lower mark off the day that had it", async () => {
      const student = await world.addStudent();
      const work = await world.addWork();
      const { id } = await world.submit(student, work.id, ist(MONDAY));
      await world.mark(id, 9);
      await world.act(marked(id), ist(MONDAY));
      clock(ist("2026-12-30"));
      await world.mark(id, 2);
      await world.act(marked(id), ist("2026-12-30"));
      expect((await world.awards(student)).slice(1)).toEqual([
        `${WEDNESDAY} ASSIGNMENT_QUALITY 9`,
        `${WEDNESDAY} ASSIGNMENT_QUALITY -7`,
      ]);
      const reasons = await db.pointEvent.findMany({
        where: { userId: student.id, reason: { not: null } },
        select: { points: true },
      });
      expect(reasons).toEqual([{ points: -7 }]);
    });

    it("counts work without a due date in full, and before it is marked", async () => {
      const student = await world.addStudent();
      const work = await world.addWork();
      const { id } = await world.submit(student, work.id, ist(TUESDAY));
      await world.act(submitted(id), ist(TUESDAY));
      expect(await world.awards(student)).toEqual([
        `${TUESDAY} ASSIGNMENT_SUBMITTED 10`,
      ]);
    });

    it("never pays less because a due date came or moved later", async () => {
      const [paid, late] = [await world.addStudent(), await world.addStudent()];
      const work = await world.addWork();
      const { id } = await world.submit(paid, work.id, ist(TUESDAY));
      await world.act(submitted(id), ist(TUESDAY));
      const dueOn = (day: string) =>
        db.attachment.update({
          where: { id: work.id },
          data: { dueDate: ist(day) },
        });
      await dueOn(MONDAY);
      await world.act(submitted(id), ist(WEDNESDAY));
      expect(await world.awards(paid)).toEqual([
        `${TUESDAY} ASSIGNMENT_SUBMITTED 10`,
      ]);

      const second = await world.submit(late, work.id, ist(TUESDAY));
      await world.act(submitted(second.id), ist(TUESDAY));
      await dueOn(WEDNESDAY);
      await world.act(submitted(second.id), ist(WEDNESDAY));
      expect(await world.awards(late)).toEqual([
        `${TUESDAY} ASSIGNMENT_SUBMITTED 6`,
        `${TUESDAY} ASSIGNMENT_SUBMITTED 4`,
      ]);
    });

    it("counts the mark of old work for the day it was handed in", async () => {
      const student = await world.addStudent();
      const handedIn = async (day: string) => {
        const work = await world.addWork();
        const { id } = await world.submit(student, work.id, ist(day));
        await world.mark(id, 7);
        await world.act(marked(id), ist(WEDNESDAY));
      };
      await handedIn("2026-12-02");
      await handedIn("2026-12-01");
      const marks = await db.pointEvent.findMany({
        where: { userId: student.id, kind: "ASSIGNMENT_QUALITY" },
        orderBy: { day: "asc" },
        select: { day: true },
      });
      expect(marks.map((row) => row.day)).toEqual(["2026-12-01", WEDNESDAY]);
    });

    it("ignores results the student's browser reported", async () => {
      const student = await world.addStudent();
      const work = await world.addWork();
      const { id } = await world.submit(student, work.id, ist(MONDAY));
      await world.mark(id, 10, { source: "tests", category: "TESTS" });
      await world.act(marked(id), ist(MONDAY));
      expect(await world.awards(student)).toEqual([
        `${MONDAY} ASSIGNMENT_SUBMITTED 10`,
      ]);
      await world.mark(id, 6, {
        source: "runner-orchestrator",
        category: "TESTS",
      });
      await world.act(marked(id), ist(MONDAY));
      expect(await world.awards(student)).toContain(
        `${WEDNESDAY} ASSIGNMENT_QUALITY 6`,
      );
    });

    it("takes everything back when the work is removed", async () => {
      const student = await world.addStudent();
      const work = await world.addWork();
      const { id } = await world.submit(student, work.id, ist(MONDAY));
      await world.mark(id, 7);
      await world.act(marked(id), ist(MONDAY));
      await db.point.deleteMany({ where: { submissionId: id } });
      await db.submission.delete({ where: { id } });
      const removed = {
        type: "submission.removed" as const,
        assignmentId: work.id,
        username: student.username,
      };
      await Promise.all([
        world.act(removed, ist(WEDNESDAY)),
        world.act(removed, ist(WEDNESDAY)),
      ]);
      const total = await db.pointEvent.aggregate({
        where: { userId: student.id },
        _sum: { points: true },
        _count: true,
      });
      expect(total).toEqual({ _sum: { points: 0 }, _count: 4 });
      expect(await world.activeDays(student)).toEqual([]);
    });

    it("keeps the value of an old award when the prices change", async () => {
      const student = await world.addStudent();
      const work = await world.addWork(ist(MONDAY));
      const { id } = await world.submit(student, work.id, ist(MONDAY));
      await world.act(submitted(id), ist(MONDAY));
      // As if it had been awarded when handing in was worth 4.
      await db.pointEvent.updateMany({
        where: { userId: student.id },
        data: { points: 4 },
      });
      await world.act(submitted(id), ist(MONDAY));
      expect(await world.awards(student)).toEqual([
        `${MONDAY} ASSIGNMENT_SUBMITTED 4`,
      ]);
    });
  });

  describe("coming back", () => {
    const submitOn = async (
      student: Awaited<ReturnType<World["addStudent"]>>,
      day: string,
    ) => {
      const work = await world.addWork();
      clock(ist(day));
      const { id } = await world.submit(student, work.id, ist(day));
      await world.act(
        { type: "submission.submitted", submissionId: id },
        ist(day),
      );
      return { id, workId: work.id };
    };
    const bonuses = async (student: { id: string }) => {
      const rows = await db.pointEvent.findMany({
        where: { userId: student.id, kind: "COMEBACK" },
        orderBy: [{ day: "asc" }, { revision: "asc" }],
      });
      return rows.map((row) => `${row.day} ${row.points}`);
    };

    beforeEach(() => world.teachWeekly("2026-09-28", "2026-11-30"));

    it("pays the first step after a break, once in 30 days", async () => {
      const student = await world.addStudent();
      for (const day of ["2026-10-01", "2026-10-09", "2026-10-10"])
        await submitOn(student, day);
      expect(await bonuses(student)).toEqual(["2026-10-09 10"]);
      await submitOn(student, "2026-10-25");
      expect(await bonuses(student)).toHaveLength(1);
      await submitOn(student, "2026-11-10");
      expect(await bonuses(student)).toEqual([
        "2026-10-09 10",
        "2026-11-10 10",
      ]);
    });

    it("waits for a real step after a class that was only open", async () => {
      const student = await world.addStudent();
      await submitOn(student, "2026-10-01");
      const day = "2026-10-09";
      clock(ist(day));
      await db.studyDay.create({
        data: { userId: student.id, day, openSec: 1200 },
      });
      const cls = await world.addClass(ist("2026-10-08"));
      await world.act(
        { type: "class.open", userId: student.id, classId: cls.id },
        ist(day),
      );
      expect(await world.activeDays(student)).toContain(`${day} STUDY`);
      expect(await bonuses(student)).toEqual([]);
      await submitOn(student, "2026-10-10");
      expect(await bonuses(student)).toEqual(["2026-10-10 10"]);
    });

    it("is not a break when the college was closed", async () => {
      const student = await world.addStudent();
      await db.holidays.create({
        data: {
          reason: "Festival",
          organizationId: world.organizationId,
          startDate: ist("2026-10-02"),
          endDate: ist("2026-10-05"),
        },
      });
      await submitOn(student, "2026-10-01");
      await submitOn(student, "2026-10-09");
      expect(await bonuses(student)).toEqual([]);
    });

    it("is not a break while there were no classes", async () => {
      const student = await world.addStudent();
      await db.class.deleteMany({
        where: {
          courseId: world.courseId,
          startTime: {
            gte: ist("2026-10-05", "00:00"),
            lt: ist("2026-10-26", "00:00"),
          },
        },
      });
      await submitOn(student, "2026-10-04");
      await submitOn(student, "2026-10-28");
      expect(await bonuses(student)).toEqual([]);
    });

    it("is taken back with the work that earned it", async () => {
      const student = await world.addStudent();
      await submitOn(student, "2026-10-01");
      const { id, workId } = await submitOn(student, "2026-10-09");
      await db.submission.delete({ where: { id } });
      await world.act(
        {
          type: "submission.removed",
          assignmentId: workId,
          username: student.username,
        },
        ist("2026-10-09", "15:00"),
      );
      expect(await bonuses(student)).toEqual([
        "2026-10-09 10",
        "2026-10-09 -10",
      ]);
    });
  });

  describe("switches and roles", () => {
    it("write nothing while points are off", async () => {
      const student = await world.addStudent();
      const cls = await world.addClass(ist(MONDAY));
      await world.attend(student, cls.id);
      await world.switchOn(
        ["engagement.points"],
        { courseId: world.courseId },
        false,
      );
      await world.act(attendanceAct(cls.id), ist(WEDNESDAY));
      expect(await world.awards(student)).toEqual([]);
    });

    it("follow the student's own college", async () => {
      const other = await world.addOrganization();
      const guest = await world.addPerson("STUDENT", other.id);
      const second = await world.addCourse(world.instructor);
      const student = await world.addStudent({ courseId: second.id });
      await world.enrol(guest, second.id);
      const cls = await world.addClass(ist(MONDAY), { courseId: second.id });
      await world.attend(student, cls.id);
      await world.attend(guest, cls.id);
      await world.switchOn(["engagement.points"], {
        organizationId: world.organizationId,
      });
      await world.act(attendanceAct(cls.id), ist(WEDNESDAY));
      expect(await world.awards(student)).toHaveLength(1);
      expect(await world.awards(guest)).toEqual([]);
    });

    it("leave staff out", async () => {
      const mentor = await world.addPerson("MENTOR", world.organizationId);
      await world.enrol(mentor, world.courseId);
      const cls = await world.addClass(ist(MONDAY));
      await world.attend(mentor, cls.id);
      await world.act(attendanceAct(cls.id), ist(WEDNESDAY));
      expect(await world.awards(mentor)).toEqual([]);
    });

    it("never touch marks", async () => {
      const student = await world.addStudent();
      const work = await world.addWork();
      const { id } = await world.submit(student, work.id, ist(MONDAY));
      await world.mark(id, 7);
      const before = await db.point.findMany({ where: { submissionId: id } });
      await world.act(
        { type: "submission.marked", submissionId: id },
        ist(MONDAY),
      );
      expect(await db.point.findMany({ where: { submissionId: id } })).toEqual(
        before,
      );
    });
  });

  describe("switching points on", () => {
    const rest = vi.fn(() => Promise.resolve());
    const run = (options: Partial<BackfillOptions> = {}) =>
      runBackfill(db, {
        scope: { courseId: world.courseId, organizationId: null },
        after: null,
        budgetMs: Infinity,
        rest,
        ...options,
      });

    /** Two pieces of work and three classes from before points were on. */
    const addPast = async (student: Person) => {
      for (const day of ["2026-10-05", "2026-10-12"]) {
        const work = await world.addWork();
        await world.submit(student, work.id, ist(day));
      }
      for (const day of ["2026-10-06", "2026-10-07", "2026-10-13"]) {
        clock(ist(day, "20:00"));
        const cls = await world.addClass(ist(day));
        await world.attend(student, cls.id);
      }
      clock(ist(WEDNESDAY));
    };
    const lifetime = async (student: Person) =>
      (
        await db.pointEvent.aggregate({
          where: { userId: student.id },
          _sum: { points: true },
        })
      )._sum.points ?? 0;

    beforeEach(() => rest.mockClear());

    it("stops after its time and goes on where it was", async () => {
      const student = await world.addStudent();
      await addPast(student);
      const seen: number[] = [];
      let after: BackfillCursor | null = null;
      do {
        after = await run({ after, budgetMs: 0 });
        seen.push(await lifetime(student));
      } while (after);
      expect(seen).toEqual([10, 20, 30, 40, 50, 50]);
    });

    it("counts nothing twice when it starts from the beginning", async () => {
      const student = await world.addStudent();
      await addPast(student);
      const half = await run({ budgetMs: 0 });
      expect(half?.position).toMatch(/^1:/);
      await Promise.all([run(), run(), run({ after: half })]);
      expect(await lifetime(student)).toBe(50);
      const rows = await db.pointEvent.count({ where: { userId: student.id } });
      expect(rows).toBe(5);
    });

    it("rests after every item, so requests come first", async () => {
      await addPast(await world.addStudent());
      await run();
      expect(rest).toHaveBeenCalledTimes(5);
      const pauses = rest.mock.calls as unknown as [number][];
      expect(pauses.every(([ms]) => ms >= 50)).toBe(true);
    });

    it("tries a broken item again and then goes on", async () => {
      const student = await world.addStudent();
      await addPast(student);
      const onEarned = vi
        .fn<() => Promise<void>>()
        .mockRejectedValueOnce(new Error("lost connection"))
        .mockResolvedValue(undefined);
      expect(await run({ onEarned })).toBeNull();
      expect(await lifetime(student)).toBe(50);
    });

    it("covers every course of a college, and only those", async () => {
      const second = await world.addCourse(world.instructor);
      const student = await world.addStudent({ courseId: second.id });
      const cls = await world.addClass(ist("2026-10-06"), {
        courseId: second.id,
      });
      await world.attend(student, cls.id);
      await run();
      expect(await lifetime(student)).toBe(0);
      const place = { organizationId: world.organizationId };
      await world.switchOn(["engagement.points"], place);
      await run({ scope: { courseId: null, ...place } });
      expect(await lifetime(student)).toBe(10);
    });
  });

  describe("looking back", () => {
    it("gives existing students their past on its own days", async () => {
      await world.switchOn(
        ["engagement.points"],
        { courseId: world.courseId },
        false,
      );
      const student = await world.addStudent();
      const work = await world.addWork();
      const { id } = await world.submit(student, work.id, ist("2026-10-05"));
      clock(ist("2026-10-07"));
      await world.mark(id, 8);
      const cls = await world.addClass(ist("2026-10-06"));
      await world.attend(student, cls.id);
      clock(ist(WEDNESDAY));
      await world.act(attendanceAct(cls.id), ist("2026-10-07"));
      expect(await world.awards(student)).toEqual([]);

      await world.switchOn(["engagement.points"], {
        courseId: world.courseId,
      });
      const act = {
        type: "feature.switchedOn" as const,
        feature: "engagement.points" as const,
        courseId: world.courseId,
        organizationId: null,
      };
      await Promise.all([
        world.act(act, ist(WEDNESDAY)),
        world.act(act, ist(WEDNESDAY)),
      ]);
      const past = [
        "2026-10-06 CLASS_ATTENDED 10",
        "2026-10-05 ASSIGNMENT_SUBMITTED 10",
        "2026-10-07 ASSIGNMENT_QUALITY 8",
      ];
      await vi.waitFor(
        async () => expect(await world.awards(student)).toEqual(past),
        10_000,
      );
      expect(await world.activeDays(student)).toEqual([
        "2026-10-05 ASSIGNMENT_SUBMITTED",
        "2026-10-06 CLASS_ATTENDED",
      ]);
    });

    it("repairs a lost act on its own day", async () => {
      const student = await world.addStudent();
      const cls = await world.addClass(ist(SUNDAY, "18:00"));
      clock(ist(SUNDAY, "22:00"));
      await world.attend(student, cls.id);
      clock(ist(NEXT_MONDAY, "00:20"));
      await settleRecent(db, new Date(), ist("2026-12-19"));
      expect(await world.awards(student)).toEqual([
        `${SUNDAY} CLASS_ATTENDED 10`,
      ]);
      expect(await world.activeDays(student)).toEqual([
        `${SUNDAY} CLASS_ATTENDED`,
      ]);
    });
  });
});
