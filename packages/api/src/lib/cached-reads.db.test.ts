import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@tutly/auth/session";
import type { Db } from "@tutly/db";
import type { FakeRedis } from "@tutly/redis/testing";
import { startFakeRedis } from "@tutly/redis/testing";

import type { TRPCContext } from "../trpc";

vi.mock("server-only", () => ({}));

const url = process.env.TEST_DATABASE_URL;
const tag = randomUUID().slice(0, 8);

describe.skipIf(!url)("cached reads against a real database", () => {
  let db: Db;
  let server: FakeRedis;
  let createCaller: (typeof import("../root"))["createCaller"];
  const users: Record<string, SessionUser> = {};
  const courses: Record<string, string> = {};

  const as = (name: string) =>
    createCaller({
      db,
      session: { user: users[name]!, session: null },
      token: null,
      source: "test",
      headers: new Headers(),
      authMethod: "session",
    } satisfies TRPCContext);

  /** Every cached procedure, with the inputs a page would send. */
  const reads = (name: string, courseId: string) => {
    const api = as(name);
    return {
      pie: () => api.statistics.getPiechartData({ courseId }),
      pieForMentor: () =>
        api.statistics.getPiechartData({
          courseId,
          mentorUsername: `mentorA-${tag}`,
        }),
      line: () =>
        api.statistics.getLinechartData({ courseId, menteesCount: 0 }),
      bar: () => api.statistics.getBarchartData({ courseId }),
    };
  };

  const answersOf = async (names: string[]) => {
    const answers: Record<string, unknown> = {};
    for (const name of names) {
      for (const [courseName, courseId] of Object.entries(courses)) {
        for (const [read, run] of Object.entries(reads(name, courseId))) {
          answers[`${name} ${courseName} ${read}`] = await run().catch(
            (error: { code: string }) => `refused: ${error.code}`,
          );
        }
      }
    }
    return answers;
  };

  beforeAll(async () => {
    server = await startFakeRedis();
    vi.stubEnv("DATABASE_URL", url);
    vi.stubEnv("REDIS_URL", server.url);
    ({ db } = await import("@tutly/db"));
    ({ createCaller } = await import("../root"));

    for (const [n, org] of ["one", "two"].entries()) {
      const organization = await db.organization.create({
        data: { name: org, orgCode: `${org}-${tag}` },
      });
      const add = async (name: string, role: SessionUser["role"]) => {
        const user = await db.user.create({
          data: {
            name,
            username: `${name}-${tag}`,
            email: `${name}-${tag}@example.com`,
            role,
            organizationId: organization.id,
          },
        });
        users[name] = { ...user, organization, adminForCourses: [] };
      };
      const suffix = n === 0 ? "" : "2";
      await add(`teacher${suffix}`, "INSTRUCTOR");
      await add(`mentorA${suffix}`, "MENTOR");
      await add(`mentorB${suffix}`, "MENTOR");
      const students = ["s1", "s2", "s3", "s4"].map((s) => s + suffix);
      for (const student of students) await add(student, "STUDENT");

      const course = await db.course.create({
        data: {
          title: org,
          isPublished: true,
          createdById: users[`teacher${suffix}`]!.id,
        },
      });
      courses[org] = course.id;
      const cls = await db.class.create({
        data: {
          title: "Class",
          course: { connect: { id: course.id } },
          video: { create: { videoType: "YOUTUBE" } },
        },
      });
      const assignment = await db.attachment.create({
        data: {
          title: "Task",
          attachmentType: "ASSIGNMENT",
          courseId: course.id,
          classId: cls.id,
        },
      });
      for (const [i, student] of students.entries()) {
        const enrolment = await db.enrolledUsers.create({
          data: {
            username: `${student}-${tag}`,
            courseId: course.id,
            mentorUsername: `${i < 2 ? "mentorA" : "mentorB"}${suffix}-${tag}`,
          },
        });
        await db.submission.create({
          data: {
            attachmentId: assignment.id,
            enrolledUserId: enrolment.id,
            status: "SUBMITTED",
            points: {
              create: { category: "OTHER", score: 10 * (n + 1) + i },
            },
          },
        });
        await db.attendance.create({
          data: {
            username: `${student}-${tag}`,
            classId: cls.id,
            attended: i !== n,
          },
        });
      }
    }
  }, 60_000);

  afterAll(async () => {
    const course = { in: Object.values(courses) };
    const username = { endsWith: `-${tag}` };
    await db.point.deleteMany({
      where: { submissions: { assignment: { courseId: course } } },
    });
    await db.submission.deleteMany({
      where: { assignment: { courseId: course } },
    });
    await db.attendance.deleteMany({ where: { username } });
    await db.attachment.deleteMany({ where: { courseId: course } });
    await db.class.deleteMany({ where: { courseId: course } });
    await db.enrolledUsers.deleteMany({ where: { courseId: course } });
    await db.course.deleteMany({ where: { id: course } });
    await db.events.deleteMany({ where: { causedBy: { username } } });
    await db.user.deleteMany({ where: { username } });
    await db.organization.deleteMany({
      where: { orgCode: { endsWith: `-${tag}` } },
    });
    await db.$disconnect();
    vi.unstubAllEnvs();
    await server.stop();
  });

  it("gives every viewer exactly what they would get without a cache", async () => {
    const names = Object.keys(users);
    const uncached: Record<string, unknown> = {};
    for (const name of names) {
      server.data.clear();
      for (const [key, value] of Object.entries(await answersOf([name]))) {
        uncached[key] = value;
      }
    }

    server.data.clear();
    await answersOf([...names].reverse());
    const entries = [...server.data.keys()].filter((key) =>
      key.startsWith("tutly:cache:"),
    );
    expect(entries.length).toBeGreaterThan(10);

    expect(await answersOf(names)).toEqual(uncached);
  }, 60_000);

  it("shows a change at once to everyone who had a cached answer", async () => {
    const input = { courseId: courses.one!, menteesCount: 0 };
    const attendees = async (name: string) =>
      (await as(name).statistics.getLinechartData(input))[0]?.attendees;
    expect(await attendees("teacher")).toBe(3);
    expect(await attendees("mentorA")).toBe(1);

    const cls = await db.class.findFirstOrThrow({
      where: { courseId: courses.one },
    });
    await as("teacher").attendances.deleteClassAttendance({ classId: cls.id });

    expect(await attendees("teacher")).toBe(0);
    expect(await attendees("mentorA")).toBe(0);
  });

  it("answers a repeated read without counting again", async () => {
    const input = { courseId: courses.one! };
    await as("teacher").statistics.getBarchartData(input);
    const find = vi.spyOn(db.attachment, "findMany");
    await as("teacher").statistics.getBarchartData(input);
    expect(find).not.toHaveBeenCalled();
    find.mockRestore();
  });
});
