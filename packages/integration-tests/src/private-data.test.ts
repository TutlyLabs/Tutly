import * as trpcRoute from "@/app/api/trpc/[trpc]/route";
import { beforeAll, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import {
  createClassroom,
  createSubmission,
  setPassword,
  uid,
} from "./harness/factories";
import { as, Browser } from "./harness/session";

const PASSWORD = "correct-horse-battery";

let room: Classroom;
let elsewhere: Classroom;
let student: Api;
let classmate: Api;

beforeAll(async () => {
  [room, elsewhere] = await Promise.all([createClassroom(), createClassroom()]);
  [student, classmate] = await Promise.all([
    as(room.student),
    as(room.classmate),
  ]);
});

describe("notes and bookmarks", () => {
  it("are kept per person", async () => {
    const objectId = room.cls.id;
    await student.notes.updateNote({
      objectId,
      category: "CLASS",
      description: "Mine",
      tags: ["one"],
    });
    await student.bookmarks.toggleBookmark({ objectId, category: "CLASS" });

    expect(await student.notes.getNotes()).toMatchObject([
      { objectId, description: "Mine", tags: ["one"] },
    ]);
    expect(await student.bookmarks.getUserBookmarks()).toMatchObject([
      { objectId },
    ]);
    expect(await classmate.notes.getNotes()).toEqual([]);
    expect(await classmate.bookmarks.getUserBookmarks()).toEqual([]);
  });

  it("are replaced and removed in place", async () => {
    const note = {
      objectId: uid(),
      category: "ASSIGNMENT" as const,
      tags: [],
    };
    const stored = () =>
      db.notes.findMany({ where: { objectId: note.objectId } });

    await student.notes.updateNote({ ...note, description: "First" });
    await student.notes.updateNote({ ...note, description: "Second" });
    expect(await stored()).toMatchObject([{ description: "Second" }]);
    await student.notes.updateNote({ ...note, description: null });
    expect(await stored()).toEqual([]);
  });
});

describe("sessions", () => {
  it("are listed without credentials and only end for their owner", async () => {
    await setPassword(room.student, PASSWORD);
    const browser = new Browser();
    await browser.signIn(room.student.username, PASSWORD);
    const stored = await db.session.findFirstOrThrow({
      where: { userId: room.student.id },
    });

    const listed = await browser.api.users.getUserSessions.query();
    expect(listed.sessions.map(({ id }) => id)).toEqual([stored.id]);
    expect(JSON.stringify(listed)).not.toContain(stored.token);
    expect(JSON.stringify(listed)).not.toContain("password");

    await expectDenied(classmate.users.deleteSession({ sessionId: stored.id }));
    expect(await db.session.count({ where: { id: stored.id } })).toBe(1);
    await student.users.deleteSession({ sessionId: stored.id });
    expect(await db.session.count({ where: { id: stored.id } })).toBe(0);
  });
});

describe("connected accounts", () => {
  const services = ["github", "google", "zoom", "gemini", "codesandbox"];
  const stored = {
    accessToken: `access-${uid()}`,
    refreshToken: `refresh-${uid()}`,
    idToken: `id-${uid()}`,
    password: `hash-${uid()}`,
  };

  beforeAll(async () => {
    await db.account.createMany({
      data: services.map((providerId) => ({
        providerId,
        accountId: uid(),
        userId: room.classmate.id,
        ...stored,
      })),
    });
    await setPassword(room.instructor, PASSWORD);
  });

  it("are listed with the end of a typed key and nothing else that is stored", async () => {
    const accounts = await classmate.oauth.getAccounts();
    expect(Object.values(accounts).map((one) => one?.providerId)).toEqual(
      expect.arrayContaining(services),
    );
    const listed = JSON.stringify(accounts);
    for (const value of Object.values(stored))
      expect(listed).not.toContain(value);

    const end = `${"*".repeat(25)}${stored.accessToken.slice(-3)}`;
    for (const { providerId, ...account } of Object.values(accounts).flatMap(
      (one) => one ?? [],
    ))
      expect(account, providerId).toMatchObject({
        accessToken: ["gemini", "codesandbox"].includes(providerId)
          ? end
          : null,
        refreshToken: null,
        idToken: null,
        password: null,
      });
  });

  it("are the same for staff viewing as the person, and never kept on the way", async () => {
    const browser = new Browser();
    await browser.signIn(room.instructor.username, PASSWORD);
    const { ok } = await browser.auth("/admin/impersonate-user", {
      userId: room.classmate.id,
    });
    expect(ok).toBe(true);

    const response = await browser.call(
      trpcRoute,
      "/api/trpc/oauth.getAccounts",
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const answer = await response.text();
    for (const path of ["/get-access-token", "/refresh-token"])
      expect((await browser.auth(path, { providerId: "google" })).status).toBe(
        404,
      );
    for (const service of services) expect(answer).toContain(service);
    for (const value of Object.values(stored))
      expect(answer).not.toContain(value);
  });
});

describe("service connections", () => {
  it("never return their secret and belong to one person", async () => {
    const privateKey = `key-${uid()}`;
    const { connection } = await student.serviceConnections.create({
      provider: "SSH",
      name: "Server",
      config: { host: "server.example.test", username: "me", port: 22 },
      privateKey,
    });
    const { id } = connection;

    const listed = await student.serviceConnections.list();
    expect(listed).toMatchObject([{ id, name: "Server", hasSecret: true }]);
    expect(JSON.stringify([connection, listed])).not.toContain(privateKey);
    const stored = await db.serviceConnection.findUniqueOrThrow({
      where: { id },
    });
    expect(stored.encryptedSecret).toBeTruthy();
    expect(stored.encryptedSecret).not.toContain(privateKey);

    expect(await classmate.serviceConnections.list()).toEqual([]);
    await expectDenied(classmate.serviceConnections.test({ id }));
    await expectDenied(classmate.serviceConnections.delete({ id }));
    await student.serviceConnections.delete({ id });
    expect(await student.serviceConnections.list()).toEqual([]);
  });
});

describe("video progress", () => {
  it("is kept per person", async () => {
    const { videoId } = room.cls;
    await student.videos.saveProgress({ videoId, positionSec: 30 });
    await student.videos.saveProgress({ videoId, positionSec: 90 });
    expect(await student.videos.getProgress({ videoId })).toMatchObject({
      positionSec: 90,
    });
    expect(await classmate.videos.getProgress({ videoId })).toBeNull();
  });
});

describe("search", () => {
  const search = async (api: Api, query: string) =>
    api.search.globalSearch({ query });

  it("finds the courses, classes and assignments of one's own courses", async () => {
    const found = async (api: Api) => {
      const [courses, classes, assignments] = await Promise.all([
        search(api, room.course.title),
        search(api, room.cls.title),
        search(api, room.assignment.title),
      ]);
      return [
        courses.courses.map(({ id }: { id: string }) => id),
        classes.classes.map(({ id }: { id: string }) => id),
        assignments.assignments.map(({ id }: { id: string }) => id),
      ];
    };

    const all = [[room.course.id], [room.cls.id], [room.assignment.id]];
    expect(await found(student)).toEqual(all);
    expect(await found(await as(room.instructor))).toEqual(all);
    for (const user of [
      room.outsider,
      elsewhere.student,
      elsewhere.mentor,
      elsewhere.instructor,
    ]) {
      expect(await found(await as(user))).toEqual([[], [], []]);
    }
  });

  it("only finds people of the same organisation", async () => {
    const { username } = room.student;
    for (const user of [elsewhere.student, elsewhere.instructor]) {
      const api = await as(user);
      expect((await search(api, username)).users).toEqual([]);
      expect(await api.chat.searchUsers({ query: username })).toEqual([]);
    }
    const found = await classmate.chat.searchUsers({ query: username });
    expect(found.map(({ id }) => id)).toEqual([room.student.id]);
  });

  it("resolves names for agents only within one's own courses", async () => {
    const lookup = async (api: Api) =>
      (
        await api.agent.resolve.lookup({
          query: room.course.title,
          kind: "course",
        })
      ).courses.map(({ id }) => id);
    expect(await lookup(student)).toEqual([room.course.id]);
    expect(await lookup(await as(room.outsider))).toEqual([]);
    expect(await lookup(await as(elsewhere.instructor))).toEqual([]);
  });
});

describe("organisations side by side", () => {
  it("do not appear in each other's lists and totals", async () => {
    await createSubmission(room.enrollment, room.assignment, { STYLING: 9 });
    const [instructor, mentor] = await Promise.all([
      as(elsewhere.instructor),
      as(elsewhere.mentor),
    ]);
    const answers = await Promise.all([
      instructor.courses.getAllCourses(),
      instructor.courses.getEnrolledCourses(),
      instructor.dashboard.getInstructorDashboardData(),
      instructor.users.getTutorManageUsersData({ limit: 100 }),
      instructor.users.getTutorActivityData({ limit: 100 }),
      instructor.report.generateReport({ courseId: "all" }),
      instructor.assignments.getAssignmentsPageData(),
      instructor.assignments.getAssignmentsDashboardData(),
      instructor.attendances.getAttendanceOfAllStudents(),
      instructor.codingPlatforms.getOrgCodingProfiles(),
      instructor.schedule.getScheduleData(),
      mentor.dashboard.getMentorDashboardData(),
      mentor.leaderboard.getLeaderboardData(),
    ]);

    const text = JSON.stringify(answers);
    expect(text).toContain(elsewhere.course.id);
    for (const secret of [
      room.course.id,
      room.cls.id,
      room.assignment.id,
      room.student.username,
      room.mentor.username,
    ]) {
      expect(text).not.toContain(secret);
    }
  });
});

describe("certificates", () => {
  it("show a student their own totals", async () => {
    const own = await createClassroom();
    await createSubmission(own.enrollment, own.assignment, { STYLING: 6 });
    const data = await (
      await as(own.student)
    ).certificates.getStudentCertificateData();
    expect(data.courses).toMatchObject([
      { courseId: own.course.id, assignmentsSubmitted: 1, totalPoints: 6 },
    ]);
    await expectDenied(
      (await as(own.instructor)).certificates.getStudentCertificateData(),
    );
  });
});
