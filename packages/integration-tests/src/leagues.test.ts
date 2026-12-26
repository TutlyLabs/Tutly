import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Role } from "@tutly/db";
import { runDaily } from "@tutly/api/lib/engagement/daily";
import {
  closeWeeks,
  joinEveryone,
  joinLeague,
} from "@tutly/api/lib/engagement/league";
import { db } from "@tutly/db";
import { addDays } from "@tutly/utils/engagement";

import type { Person, World } from "./harness/engagement";
import { callAs, createWorld, ist } from "./harness/engagement";
import { useFeatureSwitches } from "./harness/feature-switches";

const MONDAY = "2026-12-14";
const TUESDAY = "2026-12-15";
const WEDNESDAY = "2026-12-16";
const NEXT_MONDAY = "2026-12-21";

useFeatureSwitches("shared");

describe("leagues against a real database", () => {
  let world: World;

  const as = (person: Person, role?: Role) => callAs(person, role).league;

  const give = (
    student: Person,
    points: number,
    day: string,
    basis: string | null = null,
    courseId = world.courseId,
    recordedAt = ist(day),
  ) =>
    db.pointEvent.create({
      data: {
        userId: student.id,
        courseId,
        kind: "STUDY",
        refId: `${day}-${Math.random()}`,
        points,
        basis,
        day,
        createdAt: recordedAt,
      },
    });

  const addStudents = (count: number, mentor?: Person) =>
    Promise.all(
      Array.from({ length: count }, (_, index) =>
        world.addStudent({ mentor, name: `Student ${index + 1}` }),
      ),
    );

  /** Everyone gets points on `day` and joins. The first gets the most. */
  const play = async (students: Person[], day = MONDAY, step = 1) => {
    await Promise.all(
      students.map((student, index) =>
        give(student, (students.length - index) * step, day),
      ),
    );
    await joinEveryone(db, world.organizationId, new Date());
  };

  const membersOf = (weekKey: string) =>
    db.leagueMember.findMany({
      where: { weekKey, organizationId: world.organizationId },
      orderBy: { userId: "asc" },
      select: {
        userId: true,
        group: true,
        tier: true,
        finalPlace: true,
        finalPoints: true,
        movedUp: true,
      },
    });

  const newCollege = async () => {
    world = await createWorld();
    await world.switchOn(
      ["engagement.points", "engagement.league", "engagement.groupBoards"],
      { courseId: world.courseId },
    );
  };

  /** Ten students of last term played in two weeks, which opens the league. */
  const openLeague = async () => {
    const { organizationId } = world;
    const players = await Promise.all(
      Array.from({ length: 10 }, () =>
        world.addPerson("STUDENT", organizationId),
      ),
    );
    await db.leagueMember.createMany({
      data: ["2026-06-01", "2026-06-08"].flatMap((weekKey) =>
        players.map(({ id: userId }) => ({
          userId,
          weekKey,
          organizationId,
          group: 1,
          finalPoints: 3,
        })),
      ),
    });
  };

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: ist(WEDNESDAY) });
    await newCollege();
    await openLeague();
  });
  afterEach(() => vi.useRealTimers());

  describe("this week", () => {
    it("starts with the first points", async () => {
      const student = await world.addStudent();
      const work = await world.addWork();
      expect(await as(student).current()).toEqual({
        status: "NOT_JOINED",
        weekKey: MONDAY,
        endsAt: ist(NEXT_MONDAY, "00:00"),
        points: 0,
        tier: { level: 1, name: "Bronze" },
        nextTier: { level: 2, name: "Silver" },
      });
      const { id } = await world.submit(student, work.id, ist(WEDNESDAY));
      await world.act(
        { type: "submission.submitted", submissionId: id },
        ist(WEDNESDAY),
      );
      expect(await membersOf(MONDAY)).toHaveLength(1);
      expect(await as(student).current()).toMatchObject({
        status: "TOO_FEW",
        points: 10,
        joined: 1,
        needed: 5,
      });
    });

    it("opens after two weeks in a row with ten players", async () => {
      await newCollege();
      const students = await addStudents(10);
      const api = as(students[0]!);
      const weeks = Array.from({ length: 7 }, (_, index) =>
        addDays(MONDAY, 7 * index),
      );
      /** What the first student sees after `count` students played. */
      const week = async (index: number, count: number) => {
        vi.setSystemTime(ist(weeks[index]!));
        await play(students.slice(0, count), weeks[index]);
        await closeWeeks(db, new Date(), world.organizationId);
        return api.current();
      };
      expect(await week(0, 10)).toEqual({
        status: "NOT_OPEN",
        weekKey: MONDAY,
        endsAt: ist(NEXT_MONDAY, "00:00"),
        points: 10,
        tier: { level: 1, name: "Bronze" },
        nextTier: { level: 2, name: "Silver" },
        goodWeeks: 0,
        neededWeeks: 2,
        neededPlayers: 10,
      });
      expect(await week(1, 9)).toMatchObject({
        status: "NOT_OPEN",
        goodWeeks: 1,
      });
      expect(await week(2, 10)).toMatchObject({
        status: "NOT_OPEN",
        goodWeeks: 0,
      });
      expect(await week(3, 10)).toMatchObject({
        status: "NOT_OPEN",
        goodWeeks: 1,
      });
      expect(await api.lastResult()).toBeNull();
      expect(await week(4, 10)).toMatchObject({
        status: "JOINED",
        tier: { level: 1 },
      });
      // Nobody saw the weeks before, so they have no result and moved nobody.
      expect(await api.lastResult()).toBeNull();
      expect((await api.history({})).items).toEqual([]);
      const unseen = await db.leagueMember.count({
        where: { organizationId: world.organizationId, movedUp: true },
      });
      expect(unseen).toBe(0);

      expect(await week(5, 3)).toMatchObject({
        status: "TOO_FEW",
        tier: { level: 2 },
      });
      expect(await api.lastResult()).toMatchObject({ result: { place: 1 } });
      expect(await week(6, 0)).toMatchObject({ status: "NOT_JOINED" });
      expect((await api.history({})).items).toHaveLength(2);
    });

    it("lets students who joined earn on without waiting for others", async () => {
      const [joined] = await addStudents(1);
      await play([joined!]);
      const { organizationId } = world;
      await db.$transaction(async (tx) => {
        await tx.$executeRaw`
          select pg_advisory_xact_lock(
            hashtextextended(${`league:${organizationId}`}, 0)
          )`;
        await joinLeague(db, organizationId, new Date(), [joined!.id]);
      });
      expect(await membersOf(MONDAY)).toHaveLength(1);
    });

    it("shows exact places, ties, gaps and movement", async () => {
      const [a, b, c, d, e] = await addStudents(5);
      const people = [a!, b!, c!, d!, e!];
      const before = [30, 20, 10, 5, 0];
      const today = [0, 0, 10, 40, 1];
      for (const [index, student] of people.entries()) {
        if (before[index]) await give(student, before[index], MONDAY);
        if (today[index]) await give(student, today[index], WEDNESDAY);
      }
      await joinEveryone(db, world.organizationId, new Date());
      const league = await as(c!).current();
      if (league.status !== "JOINED") throw new Error(league.status);
      const { rows, me, movingUp } = league.standing;
      expect(
        rows.map(({ name, place, points, movement, isMe }) => [
          name,
          place,
          points,
          movement,
          isMe,
        ]),
      ).toEqual([
        ["Student 4", 1, 45, 3, false],
        ["Student 1", 2, 30, -1, false],
        ["Student 2", 3, 20, -1, false],
        ["Student 3", 3, 20, 0, true],
        ["Student 5", 5, 1, null, false],
      ]);
      expect(me).toEqual({
        place: 3,
        movement: 0,
        toNextPlace: 10,
        toMoveUp: null,
      });
      expect(movingUp).toBe(0);
      expect(rows.every((row) => row.student === null)).toBe(true);
    });

    it("says what it takes to move up", async () => {
      const students = await addStudents(10);
      await play(students, MONDAY, 5);
      const standing = async (student: Person) => {
        const league = await as(student).current();
        if (league.status !== "JOINED") throw new Error(league.status);
        return league.standing;
      };
      expect((await standing(students[0]!)).me).toMatchObject({
        place: 1,
        toNextPlace: null,
        toMoveUp: 0,
      });
      const last = await standing(students[9]!);
      // Four of ten move up; fourth place has 35 points, tenth has 5.
      expect(last).toMatchObject({
        movingUp: 4,
        me: { place: 10, toNextPlace: 5, toMoveUp: 30 },
      });
    });

    it("leaves out hidden students and keeps nicknames secret", async () => {
      const students = await addStudents(7);
      await play(students);
      const [hidden, secret, other] = students as [Person, Person, Person];
      await db.profile.create({
        data: { userId: hidden.id, hiddenFromRankings: true },
      });
      await db.profile.create({
        data: { userId: secret.id, nickname: "Night Owl" },
      });
      await db.user.update({
        where: { id: secret.id },
        data: { image: "https://example.test/face.jpg" },
      });

      expect(await as(hidden).current()).toMatchObject({
        status: "HIDDEN",
        points: 7,
      });
      const seen = await as(other).current();
      if (seen.status !== "JOINED") throw new Error(seen.status);
      expect(seen.standing.rows).toHaveLength(6);
      expect(seen.standing.rows[0]).toMatchObject({
        place: 1,
        name: "Night Owl",
        image: null,
      });
      const text = JSON.stringify(seen);
      for (const trace of [
        hidden.id,
        hidden.name,
        secret.id,
        secret.username,
        `"${secret.name}"`,
        "face.jpg",
      ])
        expect(text).not.toContain(trace);
    });

    it("puts a whole class into groups at once, none of them small", async () => {
      const students = await addStudents(64);
      await Promise.all(
        students.map((one, index) => give(one, 1 + index, MONDAY)),
      );
      const ids = students.map((student) => student.id);
      await Promise.all(
        [ids.slice(0, 30), ids.slice(20, 64), ids].map((some) =>
          joinLeague(db, world.organizationId, new Date(), some),
        ),
      );
      const members = await membersOf(MONDAY);
      expect(members).toHaveLength(64);
      const sizes = new Map<number, number>();
      for (const { group } of members)
        sizes.set(group, (sizes.get(group) ?? 0) + 1);
      expect(sizes.size).toBeGreaterThanOrEqual(3);
      expect(Math.min(...sizes.values())).toBeGreaterThanOrEqual(15);
      expect(Math.max(...sizes.values())).toBeLessThanOrEqual(30);
    });

    it("is as large as the week, not as the one before", async () => {
      const students = await addStudents(64);
      await play(students);
      vi.setSystemTime(ist(NEXT_MONDAY));
      await play(students.slice(0, 12), NEXT_MONDAY);
      const quiet = await membersOf(NEXT_MONDAY);
      expect(quiet).toHaveLength(12);
      expect(new Set(quiet.map((one) => one.group)).size).toBe(1);
    });

    it("repairs a student who was missed when joining", async () => {
      const students = await addStudents(5);
      await play(students.slice(0, 4));
      const late = students[4]!;
      await give(late, 3, WEDNESDAY);
      expect(await as(late).current()).toMatchObject({ status: "JOINED" });
    });

    it("pauses when the whole college is closed", async () => {
      const student = await world.addStudent();
      const holiday = (from: string, to: string) =>
        db.holidays.create({
          data: {
            reason: "Break",
            organizationId: world.organizationId,
            startDate: ist(from),
            endDate: ist(to),
          },
        });
      await give(student, 5, MONDAY);
      await holiday(MONDAY, "2026-12-18");
      await holiday("2026-12-19", "2026-12-20");
      await joinEveryone(db, world.organizationId, new Date());
      expect(await as(student).current()).toMatchObject({
        status: "PAUSED",
        points: 5,
      });
      expect(await membersOf(MONDAY)).toEqual([]);
    });

    it("is only for students of colleges and courses that use it", async () => {
      const elsewhere = await world.addOrganization();
      const stranger = await world.addPerson("STUDENT", elsewhere.id);
      const otherCourse = await world.addCourse(world.instructor);
      const outside = await world.addStudent({ courseId: otherCourse.id });
      const mentor = await world.addPerson("MENTOR", world.organizationId);
      await world.enrol(mentor, world.courseId);
      const gone = await world.addStudent();
      await db.user.update({
        where: { id: gone.id },
        data: { disabledAt: new Date() },
      });
      for (const person of [stranger, outside, mentor, gone])
        await give(person, 50, MONDAY);
      await play(await addStudents(5));
      expect(await membersOf(MONDAY)).toHaveLength(5);
      await expect(as(outside).current()).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
    });
  });

  describe("closing a week", () => {
    const close = (at = ist(NEXT_MONDAY, "00:15")) => {
      vi.setSystemTime(at);
      return closeWeeks(db, at, world.organizationId);
    };

    it("happens once, and not before late acts have landed", async () => {
      const students = await addStudents(10);
      await play(students);
      expect(await close(ist(NEXT_MONDAY, "00:14"))).toBe(0);
      const closed = await Promise.all([close(), close(), close()]);
      expect(closed.reduce((sum, one) => sum + one, 0)).toBe(1);
      const before = await membersOf(MONDAY);
      // Points that arrive later change nothing.
      await give(students[9]!, 100, "2026-12-20", null, undefined, new Date());
      expect(await close(ist("2026-12-22"))).toBe(0);
      expect(await membersOf(MONDAY)).toEqual(before);
    });

    it("gives the same result however late it runs", async () => {
      const students = await addStudents(5);
      await play(students);
      const tuesday = ist("2026-12-22");
      await give(students[4]!, 100, MONDAY, null, undefined, tuesday);
      await close(tuesday);
      const last = (await membersOf(MONDAY)).find(
        (one) => one.userId === students[4]!.id,
      );
      expect(last).toMatchObject({ finalPlace: 5, finalPoints: 1 });
    });

    it("keeps 60 late classes out of every league, but in the records", async () => {
      await world.switchOn(["engagement.streak"], { courseId: world.courseId });
      const players = await addStudents(10);
      await play(players);
      await close();
      const result = await membersOf(MONDAY);
      vi.setSystemTime(ist("2026-12-23"));
      await play(players, NEXT_MONDAY);

      // Three classes a week for twenty weeks, and two of this week.
      const days = Array.from({ length: 20 }, (_, week) => 7 * week)
        .flatMap((offset) => [offset, offset + 2, offset + 4])
        .map((offset) => addDays("2026-08-03", offset));
      const [player, absent] = [players[9]!, await world.addStudent()];
      const upload = (classIds: string[]) =>
        Promise.all(
          classIds.map((classId) =>
            world.act({ type: "attendance.changed", classId }, new Date()),
          ),
        );
      const classIds: string[] = [];
      for (const day of [...days, NEXT_MONDAY, "2026-12-22"])
        classIds.push((await world.addClass(ist(day))).id);
      const { engagement } = callAs(absent);
      expect(await engagement.streak()).toMatchObject({ run: 0, bestRun: 0 });

      for (const [index, classId] of classIds.entries()) {
        await world.attend(player, classId);
        if (index < days.length) await world.attend(absent, classId);
      }
      await upload(classIds);
      await upload(classIds);

      expect(await membersOf(MONDAY)).toEqual(result);
      expect(await as(player).current()).toMatchObject({
        status: "JOINED",
        points: 1 + 20,
      });
      expect(await as(absent).current()).toMatchObject({
        status: "NOT_JOINED",
        points: 0,
      });
      expect(await membersOf(NEXT_MONDAY)).toHaveLength(10);
      expect(await engagement.points()).toMatchObject({
        thisWeek: 0,
        lifetime: 600,
      });
      expect(await engagement.streak()).toMatchObject({ run: 60 });
      const perDay = await db.pointEvent.groupBy({
        by: ["day"],
        where: { userId: absent.id },
        _sum: { points: true },
      });
      expect(perDay).toHaveLength(60);
      expect(perDay.every((day) => day._sum.points === 10)).toBe(true);
    });

    it("moves the top places up, ties together, and nobody down", async () => {
      const students = await addStudents(12);
      // Four of twelve move up; three share fourth place.
      const points = [50, 45, 40, 30, 30, 30, 9, 8, 7, 6, 5, 4];
      for (const [index, student] of students.entries())
        await give(student, points[index]!, MONDAY);
      await joinEveryone(db, world.organizationId, new Date());
      await close();
      const result = await membersOf(MONDAY);
      const of = (index: number) =>
        result.find((one) => one.userId === students[index]!.id)!;
      expect(points.map((_, index) => of(index).finalPlace)).toEqual([
        1, 2, 3, 4, 4, 4, 7, 8, 9, 10, 11, 12,
      ]);
      expect(points.map((_, index) => of(index).movedUp)).toEqual(
        points.map((one) => one >= 30),
      );

      await play(students, NEXT_MONDAY);
      const next = await membersOf(NEXT_MONDAY);
      const tierOf = (index: number) =>
        next.find((one) => one.userId === students[index]!.id)!.tier;
      expect(points.map((_, index) => tierOf(index))).toEqual(
        points.map((one) => (one >= 30 ? 2 : 1)),
      );
    });

    it("gives no places to fewer than five and moves nobody up below ten", async () => {
      const students = await addStudents(4);
      await play(students);
      await close();
      expect((await membersOf(MONDAY)).map((one) => one.finalPlace)).toEqual([
        null,
        null,
        null,
        null,
      ]);
      const api = as(students[0]!);
      expect(await api.lastResult()).toMatchObject({
        result: { place: null, points: 4, groupSize: 0, movedUpTo: null },
        podium: [],
      });

      await play([...students, ...(await addStudents(3))], NEXT_MONDAY);
      await close(ist("2026-12-28", "00:20"));
      const second = await membersOf(NEXT_MONDAY);
      expect(second.filter((one) => one.finalPlace !== null)).toHaveLength(7);
      expect(second.some((one) => one.movedUp)).toBe(false);
    });

    it("shows the result until it is seen, with the podium", async () => {
      const students = await addStudents(10);
      await play(students, MONDAY, 2);
      const winner = as(students[0]!);
      expect(await winner.lastResult()).toBeNull();
      await close();
      await db.profile.create({
        data: { userId: students[1]!.id, hiddenFromRankings: true },
      });
      const shown = await winner.lastResult();
      expect(shown).toMatchObject({
        isSeen: false,
        result: {
          weekKey: MONDAY,
          place: 1,
          points: 20,
          groupSize: 10,
          tier: { name: "Bronze" },
          movedUpTo: { level: 2, name: "Silver" },
        },
      });
      // Second place chose to hide after the week had closed.
      expect(shown?.podium.map((row) => row.name)).toEqual([
        "Student 1",
        "Student 3",
      ]);
      await winner.markResultSeen({ weekKey: MONDAY });
      expect(await winner.lastResult()).toMatchObject({ isSeen: true });
      expect(await winner.current()).toMatchObject({
        status: "NOT_JOINED",
        weekKey: NEXT_MONDAY,
        tier: { name: "Silver" },
        nextTier: { name: "Gold" },
      });
      expect(await as(await world.addStudent()).lastResult()).toBeNull();
    });

    it("does not rank someone who hides, but keeps their tier", async () => {
      const students = await addStudents(11);
      await play(students);
      await db.profile.create({
        data: { userId: students[0]!.id, hiddenFromRankings: true },
      });
      await close();
      const result = await membersOf(MONDAY);
      const of = (index: number) =>
        result.find((one) => one.userId === students[index]!.id)!;
      expect(of(0)).toMatchObject({
        finalPlace: null,
        finalPoints: 11,
        movedUp: false,
        tier: 1,
      });
      expect(of(1)).toMatchObject({ finalPlace: 1, movedUp: true });
    });

    it("keeps a tier through quiet weeks and starts again each term", async () => {
      const students = await addStudents(10);
      const early = "2026-08-03";
      vi.setSystemTime(ist(early));
      await play(students, early);
      await close(ist("2026-08-10", "00:15"));
      const tierOn = async (week: string) => {
        vi.setSystemTime(ist(week));
        await play(students, week);
        return (await membersOf(week)).find(
          (one) => one.userId === students[0]!.id,
        )?.tier;
      };
      expect(await tierOn("2026-11-02")).toBe(2);
      expect(await tierOn("2027-01-04")).toBe(1);
    });

    it("closes last week before anyone joins the new one", async () => {
      const students = await addStudents(10);
      await play(students);
      // 00:05: too early, so Monday's first points wait.
      vi.setSystemTime(ist(NEXT_MONDAY, "00:05"));
      await play(students.slice(0, 3), NEXT_MONDAY);
      expect(await membersOf(NEXT_MONDAY)).toEqual([]);
      vi.setSystemTime(ist(NEXT_MONDAY, "00:16"));
      await joinEveryone(db, world.organizationId, new Date());
      const joined = await membersOf(NEXT_MONDAY);
      expect(joined).toHaveLength(3);
      expect(joined.every((one) => one.tier === 2)).toBe(true);
    });

    it("lists past weeks", async () => {
      const students = await addStudents(5);
      for (const week of [MONDAY, NEXT_MONDAY, "2026-12-28"]) {
        vi.setSystemTime(ist(week));
        await play(students, week);
      }
      await close(ist("2027-01-04", "09:00"));
      const api = as(students[1]!);
      const first = await api.history({ limit: 2 });
      expect(first.items.map((item) => item.weekKey)).toEqual([
        "2026-12-28",
        NEXT_MONDAY,
      ]);
      expect(first.items[0]).toMatchObject({ place: 2, groupSize: 5 });
      const rest = await api.history({ limit: 2, cursor: first.nextCursor! });
      expect(rest.items.map((item) => item.weekKey)).toEqual([MONDAY]);
      expect(rest.nextCursor).toBeNull();
    });
  });

  it("gets ready for the week by itself, as often as it runs", async () => {
    const mentor = await world.addPerson("MENTOR", world.organizationId);
    await world.enrol(mentor, world.courseId);
    const students = await addStudents(10, mentor);
    await play(students);
    // An act was lost: the work is there, but no points and no league.
    const work = await world.addWork();
    const late = await world.addStudent({ mentor });
    vi.setSystemTime(ist("2026-12-20", "23:00"));
    await world.submit(late, work.id, ist("2026-12-20", "23:00"));

    const night = ist(NEXT_MONDAY, "00:20");
    vi.setSystemTime(night);
    await Promise.all([runDaily(db, night), runDaily(db, night)]);
    await runDaily(db, night);
    const finished = await membersOf(MONDAY);
    expect(finished.filter((one) => one.finalPlace !== null)).toHaveLength(10);
    // Repaired on its own day, which is no longer in any league.
    expect(await world.awards(late)).toEqual([
      "2026-12-20 ASSIGNMENT_SUBMITTED 10",
    ]);
    expect(await membersOf(NEXT_MONDAY)).toEqual([]);
  });

  describe("mentor groups", () => {
    const addMentor = async (name: string) => {
      const mentor = await world.addPerson(
        "MENTOR",
        world.organizationId,
        name,
      );
      await world.enrol(mentor, world.courseId);
      return mentor;
    };
    const input = () => ({ courseId: world.courseId });

    it("compete on the average, where one star counts up to 100", async () => {
      const [asha, ravi, tiny] = [
        await addMentor("Asha"),
        await addMentor("Ravi"),
        await addMentor("Tiny"),
      ];
      const own = await addStudents(5, asha);
      const rivals = await addStudents(4, ravi);
      const pair = await addStudents(2, tiny);
      await give(own[0]!, 900, MONDAY);
      await give(own[1]!, 20, MONDAY);
      await give(
        own[2]!,
        50,
        MONDAY,
        null,
        (await world.addCourse(world.instructor)).id,
      );
      for (const rival of rivals) await give(rival, 10, TUESDAY);
      await give(pair[0]!, 80, TUESDAY);

      const board = await as(own[1]!).mentorGroup(input());
      expect(board).toMatchObject({
        status: "READY",
        mentor: { name: "Asha" },
        members: 5,
        average: 24,
        lastWeekAverage: 0,
        myPoints: 20,
        isHidden: false,
      });
      // Two members would show what one of them did, so they do not race.
      expect(board?.otherGroups).toEqual([
        { mentor: expect.objectContaining({ name: "Ravi" }), average: 10 },
      ]);
      expect(
        board?.rows.map((row) => [row.name, row.place, row.points]),
      ).toEqual([
        ["Student 1", 1, 900],
        ["Student 2", 2, 20],
      ]);
    });

    it("show the mentor everyone, and who is behind a nickname", async () => {
      const mentor = await addMentor("Asha");
      const students = await addStudents(5, mentor);
      await give(students[0]!, 12, MONDAY, "CLASS_OPEN:x");
      await db.profile.create({
        data: {
          userId: students[0]!.id,
          nickname: "Comet",
          hiddenFromRankings: true,
        },
      });
      const board = await as(mentor, "MENTOR").mentorGroup(input());
      expect(board?.rows).toHaveLength(5);
      expect(board?.rows[0]).toMatchObject({
        name: "Comet",
        points: 12,
        classOpenPoints: 12,
        student: { username: students[0]!.username, name: "Student 1" },
      });
      const seen = await as(students[1]!).mentorGroup(input());
      expect(seen).toMatchObject({ status: "READY", rows: [] });
      expect(JSON.stringify(seen)).not.toContain("Comet");
    });

    it("say when nobody has started, or the group is too small", async () => {
      const [big, small] = [await addMentor("Big"), await addMentor("Small")];
      const [member] = await addStudents(5, big);
      const [first, second] = await addStudents(2, small);
      await give(second!, 30, MONDAY);
      expect(await as(member!).mentorGroup(input())).toMatchObject({
        status: "NOT_STARTED",
        average: 0,
        rows: [],
      });
      expect(await as(first!).mentorGroup(input())).toMatchObject({
        status: "TOO_SMALL",
        average: 15,
        rows: [],
      });
      expect(
        await as(await world.addStudent()).mentorGroup(input()),
      ).toBeNull();
    });

    it("count a student for the mentor they have now", async () => {
      const [old, next] = [await addMentor("Old"), await addMentor("New")];
      const students = await addStudents(5, old);
      const mover = students[0]!;
      await give(mover, 40, MONDAY);
      await give(mover, 25, addDays(MONDAY, -7));
      const api = as(mover);
      expect(await api.mentorGroup(input())).toMatchObject({
        mentor: { name: "Old" },
        average: 8,
        lastWeekAverage: 5,
      });
      await db.enrolledUsers.updateMany({
        where: { username: mover.username },
        data: { mentorUsername: next.username },
      });
      expect(await api.mentorGroup(input())).toMatchObject({
        mentor: { name: "New" },
        members: 1,
        average: 40,
      });
    });

    it("are closed to other courses and colleges", async () => {
      const elsewhere = await world.addOrganization();
      const stranger = await world.addPerson("STUDENT", elsewhere.id);
      await expect(as(stranger).mentorGroup(input())).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
    });
  });

  describe("course top 10", () => {
    const input = () => ({ courseId: world.courseId });

    it("shows ten, and everyone their own place", async () => {
      const students = await addStudents(13);
      await play(students);
      const last = await as(students[12]!).courseTop(input());
      expect(last.status).toBe("READY");
      expect(last.rows).toHaveLength(10);
      expect(last.rows.some((row) => row.isMe)).toBe(false);
      expect(last.me).toMatchObject({ place: 13, points: 1, isMe: true });
      const first = await as(students[0]!).courseTop(input());
      expect(first.rows[0]).toMatchObject({ place: 1, isMe: true });

      await db.profile.create({
        data: { userId: students[0]!.id, hiddenFromRankings: true },
      });
      const hidden = await as(students[0]!).courseTop(input());
      expect(hidden).toMatchObject({ isHidden: true, me: { place: 1 } });
      expect(hidden.rows.map((row) => row.name)).not.toContain("Student 1");
    });

    it("says when there is nothing, or too little, to rank", async () => {
      const students = await addStudents(5);
      const api = as(students[0]!);
      expect(await api.courseTop(input())).toEqual({
        status: "NOT_STARTED",
        rows: [],
        me: null,
        myPoints: 0,
        isHidden: false,
      });
      await play(students.slice(0, 4));
      expect(await api.courseTop(input())).toMatchObject({
        status: "TOO_FEW",
        rows: [],
        me: null,
        myPoints: 4,
      });
    });

    it("lets only staff see who is behind a nickname", async () => {
      const students = await addStudents(5);
      await play(students);
      await give(students[0]!, 3, TUESDAY, "CLASS_OPEN:x");
      await db.profile.create({
        data: { userId: students[0]!.id, nickname: "Comet" },
      });
      const staff = await as(world.instructor, "INSTRUCTOR").courseTop(input());
      expect(staff.rows[0]).toMatchObject({
        name: "Comet",
        classOpenPoints: 3,
        student: { name: "Student 1" },
      });
      const seen = await as(students[1]!).courseTop(input());
      expect(seen.rows[0]).toMatchObject({
        name: "Comet",
        classOpenPoints: null,
        student: null,
      });
      expect(JSON.stringify(seen)).not.toContain(students[0]!.id);
    });
  });

  it("points staff to unusual weeks", async () => {
    const [jump, steady, open, fresh] = await addStudents(4);
    for (const offset of [-28, -21, -14, -7]) {
      const day = addDays(MONDAY, offset);
      await give(jump!, 10, day);
      await give(steady!, 60, day);
    }
    await give(jump!, 90, MONDAY);
    await give(steady!, 70, MONDAY);
    await give(fresh!, 80, MONDAY);
    await give(open!, 9, MONDAY, "CLASS_OPEN:x");
    await give(open!, 5, MONDAY);
    const input = { courseId: world.courseId, weekKey: MONDAY };
    const found = await as(world.instructor, "INSTRUCTOR").audit(input);
    expect(found).toMatchObject([
      {
        student: { id: jump!.id, name: "Student 1" },
        points: 90,
        reasons: ["SUDDEN_JUMP"],
      },
      {
        student: { name: "Student 3" },
        points: 14,
        classOpenPoints: 9,
        reasons: ["MOSTLY_CLASS_OPEN"],
      },
    ]);
    const elsewhere = await world.addOrganization();
    const stranger = await world.addPerson("INSTRUCTOR", elsewhere.id);
    await expect(as(stranger, "INSTRUCTOR").audit(input)).rejects.toMatchObject(
      { code: "NOT_FOUND" },
    );
  });
});
