import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Role } from "@tutly/db";
import { createCaller } from "@tutly/api";
import { db } from "@tutly/db";
import { addDays } from "@tutly/utils/engagement";
import { HTML_STARTER } from "@tutly/utils/playground-starter";

import type { Person, World } from "./harness/engagement";
import { callAs, createWorld, ist } from "./harness/engagement";
import { useFeatureSwitches } from "./harness/feature-switches";

const MONDAY = "2026-12-14";
const WEDNESDAY = "2026-12-16";

useFeatureSwitches("shared");

describe("engagement API against a real database", () => {
  let world: World;

  const as = (person: Person, role?: Role) => callAs(person, role).engagement;

  const submitOn = async (student: Person, day: string) => {
    const work = await world.addWork();
    const at = ist(day);
    const { id } = await world.submit(student, work.id, at);
    vi.setSystemTime(at);
    await world.act({ type: "submission.submitted", submissionId: id }, at);
    vi.setSystemTime(ist(WEDNESDAY));
    return work;
  };

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: ist(WEDNESDAY) });
    world = await createWorld();
    await world.switchOn(
      [
        "engagement.points",
        "engagement.streak",
        "engagement.comeback",
        "engagement.classOpenPoints",
      ],
      { courseId: world.courseId },
    );
  });
  afterEach(() => vi.useRealTimers());

  it("shows a new student empty states instead of errors", async () => {
    const student = await world.addStudent();
    const api = as(student);
    expect(await api.points()).toMatchObject({ thisWeek: 0, lifetime: 0 });
    expect(await api.history({})).toEqual({ items: [], nextCursor: null });
    expect(await api.comeback()).toBeNull();
    expect(await api.settings()).toEqual({
      hiddenFromRankings: false,
      nickname: null,
    });
    expect(await api.streak()).toMatchObject({
      run: 0,
      bestRun: 0,
      pace: 3,
      nextPace: null,
      hasChosenPace: false,
      // Wednesday to Sunday are five days: 3 x 5 / 7 rounds down to 2.
      week: {
        weekKey: MONDAY,
        target: 2,
        activeDays: 0,
        hasClasses: false,
      },
    });
  });

  it("says what counts this week, and does not promise attendance", async () => {
    const { ways } = await as(await world.addStudent()).points();
    expect(
      ways.filter((way) => !way.countsThisWeek).map((way) => way.kind),
    ).toEqual(["CLASS_ATTENDED"]);
    expect(ways).toContainEqual({
      kind: "ASSIGNMENT_SUBMITTED",
      points: 10,
      perDay: 5,
      countsThisWeek: true,
    });
  });

  it("remembers the best week", async () => {
    const student = await world.addStudent();
    expect((await as(student).points()).bestWeek).toBeNull();
    for (const day of ["2026-11-30", "2026-12-06", "2026-12-07", WEDNESDAY])
      await submitOn(student, day);
    // A Sunday belongs to the week of the Monday before.
    expect((await as(student).points()).bestWeek).toEqual({
      weekKey: "2026-11-30",
      points: 20,
    });
  });

  it("refuses starter code nobody changed, where points are on", async () => {
    const student = await world.addStudent();
    const work = await world.addWork();
    const handIn = (files: Record<string, string>) =>
      callAs(student).submissions.createSubmission({
        assignmentDetails: {
          id: work.id,
          maxSubmissions: 1,
          class: { courseId: world.courseId },
        },
        files,
        mentorDetails: { mentor: { username: "nobody" } },
      });
    const count = () =>
      db.submission.count({ where: { attachmentId: work.id } });
    const untouched = {
      ...HTML_STARTER,
      "/index.html": `${HTML_STARTER["/index.html"]}\n\n`,
      "/package.json": '{"main":"/index.js"}',
    };
    await expect(handIn(untouched)).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(await count()).toBe(0);
    await handIn({ ...untouched, "/index.js": "alert('mine')" });
    expect(await count()).toBe(1);

    await db.submission.deleteMany({ where: { attachmentId: work.id } });
    const place = { courseId: world.courseId };
    await world.switchOn(["engagement.points"], place, false);
    await handIn(untouched);
    expect(await count()).toBe(1);
  });

  it("adds up the week and pages through the history", async () => {
    const student = await world.addStudent();
    const other = await world.addStudent();
    await submitOn(student, "2026-12-10");
    const latest = await submitOn(student, WEDNESDAY);
    await submitOn(student, MONDAY);
    await submitOn(other, MONDAY);
    const api = as(student);
    expect(await api.points()).toMatchObject({ thisWeek: 20, lifetime: 30 });

    const first = await api.history({ limit: 2 });
    expect(first.items.map((item) => item.day)).toEqual([WEDNESDAY, MONDAY]);
    expect(first.items[0]).toMatchObject({
      kind: "ASSIGNMENT_SUBMITTED",
      title: latest.title,
      points: 10,
      reason: null,
      courseId: world.courseId,
    });
    const rest = await api.history({ limit: 2, cursor: first.nextCursor! });
    expect(rest.items.map((item) => item.day)).toEqual(["2026-12-10"]);
    expect(rest.nextCursor).toBeNull();
    const foreign = await as(other).history({ cursor: first.items[0]!.id });
    expect(foreign.items.length).toBeLessThanOrEqual(1);
  });

  describe("streak", () => {
    it("is protected by the holidays of the student's own college only", async () => {
      const student = await world.addStudent();
      const lastWeek = addDays(MONDAY, -7);
      await world.teachWeekly(addDays(MONDAY, -14), MONDAY);
      for (const offset of [-14, -13, -12, -11, -7, -6])
        await submitOn(student, addDays(MONDAY, offset));
      const elsewhere = await world.addOrganization();
      const holiday = (organizationId: string) =>
        db.holidays.create({
          data: {
            reason: "Festival",
            organizationId,
            startDate: ist(addDays(lastWeek, 2)),
            endDate: ist(addDays(lastWeek, 4)),
          },
        });
      await holiday(elsewhere.id);
      expect(await as(student).streak()).toMatchObject({ run: 0, bestRun: 6 });
      await holiday(world.organizationId);
      expect(await as(student).streak()).toMatchObject({ run: 6 });
    });

    it("pauses in a finished week without classes", async () => {
      const student = await world.addStudent();
      await world.teachWeekly(addDays(MONDAY, -21), addDays(MONDAY, -21));
      for (const offset of [-21, -20, -19])
        await submitOn(student, addDays(MONDAY, offset));
      const api = as(student);
      expect(await api.streak()).toMatchObject({
        run: 3,
        week: { target: 3, hasClasses: false },
      });
      await world.teachWeekly(addDays(MONDAY, -7), MONDAY);
      expect(await api.streak()).toMatchObject({
        run: 0,
        bestRun: 3,
        week: { hasClasses: true },
      });
    });

    it("does not count days before the student joined", async () => {
      const student = await world.addStudent();
      await db.enrolledUsers.updateMany({
        where: { username: student.username },
        data: { startDate: ist(addDays(MONDAY, 1)) },
      });
      const { week } = await as(student).streak();
      expect(week.days.map((day) => day.protectedBy)).toEqual([
        "NOT_ENROLLED",
        ...Array.from({ length: 6 }, () => null),
      ]);
    });

    it("applies a new pace from Monday, or at once in the first week", async () => {
      const student = await world.addStudent();
      const api = as(student);
      expect(await api.setPace({ pace: 3 })).toEqual({
        pace: 3,
        fromWeek: MONDAY,
      });
      expect(await api.streak()).toMatchObject({
        pace: 3,
        nextPace: null,
        hasChosenPace: true,
      });

      await submitOn(student, addDays(MONDAY, -3));
      const nextMonday = addDays(MONDAY, 7);
      expect(await api.setPace({ pace: 5 })).toEqual({
        pace: 5,
        fromWeek: nextMonday,
      });
      expect(await api.streak()).toMatchObject({ pace: 3, nextPace: 5 });
      await api.setPace({ pace: 4 });
      vi.setSystemTime(ist(nextMonday, "00:00"));
      expect(await api.streak()).toMatchObject({ pace: 4, nextPace: null });
    });
  });

  describe("coming back", () => {
    it("offers steps and ticks what is done until midnight", async () => {
      const student = await world.addStudent();
      await submitOn(student, "2026-12-01");
      await world.teachWeekly("2026-11-30", "2026-12-07");
      const missed = await world.addClass(ist(addDays(MONDAY, -2)));
      const attended = await world.addClass(ist(addDays(MONDAY, -1)));
      await world.attend(student, attended.id);
      await world.addClass(ist(addDays(WEDNESDAY, 1)));
      await world.addWork(ist(addDays(MONDAY, -1)));
      const due = await world.addWork(ist(addDays(WEDNESDAY, 2)));
      await world.addWork(ist(addDays(WEDNESDAY, 5)));

      const api = as(student);
      const plan = await api.comeback();
      expect(plan).toMatchObject({
        lastActiveDay: "2026-12-01",
        bestRun: 1,
        bonusPoints: 10,
      });
      const steps = (current: typeof plan) =>
        current?.steps.map((step) => [step.kind, step.refId, step.isDone]);
      expect(steps(plan)).toEqual([
        ["RECORDING", missed.id, false],
        ["ASSIGNMENT", due.id, false],
      ]);

      const { id } = await world.submit(student, due.id, ist(WEDNESDAY));
      await world.act(
        { type: "submission.submitted", submissionId: id },
        ist(WEDNESDAY),
      );
      expect(steps(await api.comeback())).toContainEqual([
        "ASSIGNMENT",
        due.id,
        true,
      ]);
      expect(await api.points()).toMatchObject({ thisWeek: 20 });
      vi.setSystemTime(ist(addDays(WEDNESDAY, 1), "00:00"));
      expect(await api.comeback()).toBeNull();
    });

    it("offers recent work without a due date, the newest first", async () => {
      const student = await world.addStudent();
      await submitOn(student, "2026-12-01");
      await world.teachWeekly("2026-11-30", "2026-12-07");
      await world.addWork(null, { createdAt: ist("2026-11-01") });
      await world.addWork(null, { createdAt: ist("2026-12-03") });
      const newest = await world.addWork(null, {
        createdAt: ist("2026-12-08"),
      });
      const plan = await as(student).comeback();
      expect(plan?.steps).toContainEqual(
        expect.objectContaining({
          kind: "ASSIGNMENT",
          refId: newest.id,
          dueAt: null,
        }),
      );
    });
  });

  describe("class notes", () => {
    const document = (text: string) => ({ children: [{ text }] });

    it("count as study once the server has compared them", async () => {
      const student = await world.addStudent();
      const cls = await world.addClass(ist(MONDAY));
      const task = "Write a counter that keeps its value between two calls";
      await world.addWork(null, { classId: cls.id, details: task });
      const { notes } = callAs(student);
      const save = (text: string) =>
        notes.updateNote({
          objectId: cls.id,
          category: "CLASS",
          description: null,
          descriptionJson: document(text),
          tags: [],
        });
      const own =
        "Closures keep the variables of the outer function alive after it returned";
      await save(own);
      await vi.waitFor(async () => {
        const study = await as(student).classStudy({ classId: cls.id });
        expect(study).toMatchObject({ writtenSec: 24, hasEarned: false });
      });
      vi.setSystemTime(ist(WEDNESDAY, "12:05"));
      await save(`${own} ${task}`);
      await new Promise((resolve) => setTimeout(resolve, 300));
      const { week } = await as(student).streak();
      // The copied task adds little more than the seam between the two.
      expect(week.days[2]!.study.writtenSec).toBeLessThan(40);
      expect(week.days[2]).toMatchObject({
        isActive: false,
        because: [],
        study: { openSec: 0, restsOn: null },
      });
    });

    it("are only compared where points or the streak are on", async () => {
      const student = await world.addStudent();
      const cls = await world.addClass(ist(MONDAY));
      const reads = vi.fn();
      const watched = db.$extends({
        query: {
          notes: {
            findUnique: ({ args, query }) => {
              reads();
              return query(args);
            },
          },
        },
      });
      const { notes } = createCaller({
        db: watched as unknown as typeof db,
        session: {
          user: { ...student, role: "STUDENT", adminForCourses: [] },
          session: null,
        },
        token: null,
        source: "integration-tests",
        headers: new Headers(),
        authMethod: "session",
      } as unknown as Parameters<typeof createCaller>[0]);
      const save = (text: string) =>
        notes.updateNote({
          objectId: cls.id,
          category: "CLASS",
          description: text,
          tags: [],
        });
      await save("Closures remember where they were made");
      expect(reads).toHaveBeenCalledTimes(1);
      const place = { courseId: world.courseId };
      await world.switchOn(["engagement.points"], place, false);
      await save("Closures remember where they were made, and when");
      expect(reads).toHaveBeenCalledTimes(2);
      await world.switchOn(["engagement.streak"], place, false);
      await save("Closures remember where they were made, and why");
      expect(reads).toHaveBeenCalledTimes(2);
      expect(
        await db.notes.findFirst({ where: { objectId: cls.id } }),
      ).toMatchObject({ description: expect.stringContaining("and why") });
    });

    it("leave a measured class to its player", async () => {
      const student = await world.addStudent();
      const cls = await world.addClass(ist(MONDAY), { videoType: "HLS" });
      expect(await as(student).classStudy({ classId: cls.id })).toBeNull();
    });
  });

  describe("settings", () => {
    it("change one at a time", async () => {
      const api = as(await world.addStudent());
      await api.updateSettings({ nickname: "  Night   Owl " });
      expect(await api.updateSettings({ hiddenFromRankings: true })).toEqual({
        hiddenFromRankings: true,
        nickname: "Night Owl",
      });
      expect(await api.updateSettings({ nickname: null })).toMatchObject({
        hiddenFromRankings: true,
        nickname: null,
      });
    });

    it("refuse a name that belongs to someone else in the college", async () => {
      const rival = await world.addStudent({ name: "Asha Rao" });
      const api = as(await world.addStudent());
      const elsewhere = await world.addOrganization();
      const stranger = await world.addPerson("STUDENT", elsewhere.id);
      await as(rival).updateSettings({ nickname: "Comet" });
      for (const nickname of [
        "asha rao",
        "Asha\u200b Rao",
        "ASHA  RAO",
        rival.username,
        "comet",
      ]) {
        await expect(api.updateSettings({ nickname })).rejects.toMatchObject({
          code: "CONFLICT",
        });
      }
      await expect(
        as(stranger).updateSettings({ nickname: "Comet" }),
      ).resolves.toMatchObject({ nickname: "Comet" });
      await expect(
        api.updateSettings({ nickname: "a\u200b\u200b" }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    });
  });

  describe("badges", () => {
    beforeEach(() =>
      world.switchOn(["engagement.badges"], { courseId: world.courseId }),
    );

    it("come from real records, are news once, and stay", async () => {
      const student = await world.addStudent();
      const api = as(student);
      expect(await api.badges()).toMatchObject({
        earned: [],
        level: { level: 1, points: 0, nextAt: 10 },
        surprisesLeft: 2,
      });

      const work = await submitOn(student, WEDNESDAY);
      const submission = await db.submission.findFirstOrThrow({
        where: { attachmentId: work.id },
      });
      await world.mark(submission.id, 9);
      const [first, again] = await Promise.all([api.badges(), api.badges()]);
      const ids = ["feedback", "first", "top"];
      const idsOf = (wall: typeof first) =>
        wall.earned.map((badge) => badge.id).sort();
      expect(idsOf(first)).toEqual(ids);
      expect(idsOf(again)).toEqual(ids);
      expect(first.earned.every((badge) => !badge.isSeen)).toBe(true);
      expect(first.open.map((badge) => badge.id)).not.toContain("onTime");

      await api.markBadgesSeen({ ids: ["first", "gold"] });
      await db.point.deleteMany({ where: { submissionId: submission.id } });
      await db.submission.delete({ where: { id: submission.id } });
      const after = await api.badges();
      expect(idsOf(after)).toEqual(ids);
      expect(
        after.earned.filter((badge) => badge.isSeen).map((badge) => badge.id),
      ).toEqual(["first"]);
    });

    it("show on the profile, the latest first, as long as they are on", async () => {
      const student = await world.addStudent();
      const classmate = await world.addStudent();
      const day = (of: string) => ({
        count: 1,
        at: `2026-12-${of}T06:00:00.000Z`,
        course: null,
        isSeen: true,
      });
      await db.profile.create({
        data: {
          userId: student.id,
          badges: { first: day("01"), late: day("05"), top: day("03") },
        },
      });
      const shown = async () => {
        const page = await callAs(classmate).users.getPublicProfile({
          username: student.username,
        });
        return "badges" in page ? page.badges : null;
      };
      expect(await shown()).toEqual([
        { id: "top", count: 1 },
        { id: "first", count: 1 },
      ]);

      await callAs(student).profile.setHiddenSections({
        sections: ["activity"],
      });
      expect(await shown()).toEqual([]);
      await callAs(student).profile.setHiddenSections({ sections: [] });
      await world.switchOn(
        ["engagement.badges"],
        { courseId: world.courseId },
        false,
      );
      expect(await shown()).toEqual([]);
    });

    it("are only for students of a course that uses them", async () => {
      const other = await world.addCourse(world.instructor);
      const outside = await world.addStudent({ courseId: other.id });
      await expect(as(outside).badges()).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
    });
  });

  describe("removing a nickname", () => {
    const setUp = async () => {
      const student = await world.addStudent({ name: "Asha Rao" });
      await as(student).updateSettings({ nickname: "Rude Name" });
      const { courseId } = world;
      const { username } = student;
      return { student, input: { courseId, username, nickname: "Rude Name" } };
    };

    it("puts a neutral one in its place and tells the student once", async () => {
      const { student, input } = await setUp();
      const staff = as(world.instructor, "INSTRUCTOR");
      const answers = [
        await staff.removeNickname(input),
        await staff.removeNickname(input),
      ];
      expect(answers).toEqual([{ isRemoved: true }, { isRemoved: false }]);
      const { nickname } = await as(student).settings();
      expect(nickname).toMatch(/^Student \d{6}$/);
      const told = await db.notification.findMany({
        where: { intendedForId: student.id },
      });
      expect(told).toHaveLength(1);
      expect(told[0]).toMatchObject({
        causedById: world.instructor.id,
        message: expect.stringContaining(nickname!),
      });
      expect(told[0]!.message).not.toContain("Rude Name");
      expect(
        await as(student).updateSettings({ nickname: "Night Owl" }),
      ).toMatchObject({ nickname: "Night Owl" });
    });

    it("is only for the course's own staff and students", async () => {
      const { student, input } = await setUp();
      const outsider = await world.addPerson("STUDENT", world.organizationId);
      const elsewhere = await world.addOrganization();
      const stranger = await world.addPerson("INSTRUCTOR", elsewhere.id);
      const mentor = await world.addPerson("MENTOR", world.organizationId);
      await world.enrol(mentor, world.courseId);
      const { username } = outsider;
      for (const [call, code] of [
        [as(student).removeNickname(input), "FORBIDDEN"],
        [as(mentor, "MENTOR").removeNickname(input), "FORBIDDEN"],
        [as(stranger, "INSTRUCTOR").removeNickname(input), "NOT_FOUND"],
        [
          as(world.instructor, "INSTRUCTOR").removeNickname({
            ...input,
            username,
          }),
          "NOT_FOUND",
        ],
      ] as const)
        await expect(call).rejects.toMatchObject({ code });
      expect(await as(student).settings()).toMatchObject({
        nickname: "Rude Name",
      });
    });
  });

  describe("removing points", () => {
    const reason = "Copied answers";

    it("shows the reason, repeats nothing and stops at zero", async () => {
      const student = await world.addStudent();
      await submitOn(student, MONDAY);
      const staff = as(world.instructor, "INSTRUCTOR");
      const input = {
        courseId: world.courseId,
        username: student.username,
        points: -4,
        reason,
      };
      await Promise.all([staff.adjustPoints(input), staff.adjustPoints(input)]);
      expect(await as(student).points()).toMatchObject({ lifetime: 6 });
      const [latest] = (await as(student).history({})).items;
      expect(latest).toMatchObject({
        kind: "STAFF_ADJUSTMENT",
        points: -4,
        reason,
      });

      await staff.adjustPoints({ ...input, points: -500, reason: "The rest" });
      expect(await as(student).points()).toMatchObject({
        thisWeek: 0,
        lifetime: 0,
      });
      await expect(
        staff.adjustPoints({ ...input, reason: "Nothing left" }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    });

    it("is only for the course's own staff and students", async () => {
      const student = await world.addStudent();
      const outsider = await world.addPerson("STUDENT", world.organizationId);
      await submitOn(student, MONDAY);
      const input = {
        courseId: world.courseId,
        username: student.username,
        points: -4,
        reason,
      };
      const elsewhere = await world.addOrganization();
      const stranger = await world.addPerson("INSTRUCTOR", elsewhere.id);
      const mentor = await world.addPerson("MENTOR", world.organizationId);
      await world.enrol(mentor, world.courseId);
      const denied = [
        as(student).adjustPoints(input),
        as(mentor, "MENTOR").adjustPoints(input),
        as(stranger, "INSTRUCTOR").adjustPoints(input),
        as(world.instructor, "INSTRUCTOR").adjustPoints({
          ...input,
          username: outsider.username,
        }),
      ];
      const codes = await Promise.all(
        denied.map((call) =>
          call.then(
            () => "OK",
            (error: { code: string }) => error.code,
          ),
        ),
      );
      expect(codes).toEqual([
        "FORBIDDEN",
        "FORBIDDEN",
        "NOT_FOUND",
        "NOT_FOUND",
      ]);
      expect(await as(student).points()).toMatchObject({ lifetime: 10 });
    });
  });
});
