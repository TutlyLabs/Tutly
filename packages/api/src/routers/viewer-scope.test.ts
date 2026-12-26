import { TRPCError } from "@trpc/server";
import { describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@tutly/auth/session";
import type { Role } from "@tutly/db/browser";
import { Prisma } from "@tutly/db/client";

import type { SessionContext, TRPCContext } from "../trpc";
import { appRouter } from "../root";
import { createCallerFactory } from "../trpc";

vi.mock("@tutly/db", () => ({ db: {} }));
vi.mock("@tutly/storage", () => ({}));

const COURSE = {
  id: "course-1",
  createdById: "INSTRUCTOR",
  createdBy: { organizationId: "org-1" },
  courseAdmins: [],
};

function caller(role: Role, db: object) {
  const user = {
    id: role,
    username: role,
    role,
    organizationId: "org-1",
    organization: { id: "org-1" },
    adminForCourses: [],
  } as unknown as SessionUser;

  return createCallerFactory(appRouter)({
    db: {
      course: { findUnique: vi.fn().mockResolvedValue(COURSE) },
      enrolledUsers: {
        count: vi.fn().mockResolvedValue(1),
        findFirst: vi.fn().mockResolvedValue({ id: "enrolment-1" }),
        findMany: vi.fn().mockResolvedValue([]),
      },
      ...db,
    } as unknown as TRPCContext["db"],
    session: { user, session: {} } as unknown as SessionContext,
    token: null,
    source: "test",
    headers: new Headers(),
    authMethod: "session",
  });
}

async function codeOf(run: () => Promise<unknown>) {
  try {
    await run();
  } catch (error) {
    return error instanceof TRPCError ? error.code : String(error);
  }
  return "OK";
}

function whereOf(query: ReturnType<typeof vi.fn>) {
  const args = query.mock.lastCall?.[0] as { where?: object } | undefined;
  return args?.where;
}

function filtersOf(query: ReturnType<typeof vi.fn>) {
  const [strings, ...values] = (query.mock.lastCall ?? []) as [
    TemplateStringsArray?,
    ...Prisma.Sql[],
  ];
  return strings && Prisma.sql(strings, ...values).values;
}

const ROLES: Role[] = ["STUDENT", "MENTOR", "INSTRUCTOR"];

describe("classes.getClassDetails", () => {
  it.each(ROLES)(
    "returns the class and its attachments to %s",
    async (role) => {
      const findUnique = vi.fn().mockResolvedValue({
        id: "class-1",
        courseId: "course-1",
        video: { videoType: "DRIVE", videoLink: null, timeStamps: null },
      });
      await caller(role, { class: { findUnique } }).classes.getClassDetails({
        id: "class-1",
      });

      const query = findUnique.mock.lastCall?.[0] as {
        include: { attachments: { select: Record<string, unknown> } };
      };
      expect(Object.keys(query.include).sort()).toEqual([
        "Folder",
        "attachments",
        "video",
      ]);
      expect(Object.keys(query.include.attachments)).toEqual(["select"]);
      expect(Object.keys(query.include.attachments.select).sort()).toEqual([
        "attachmentType",
        "classId",
        "courseId",
        "createdAt",
        "details",
        "detailsJson",
        "dueDate",
        "id",
        "link",
        "maxSubmissions",
        "submissionMode",
        "title",
        "updatedAt",
      ]);
    },
  );
});

describe("leaderboard.getTutorLeaderboardData", () => {
  const load = async (role: Role) => {
    const $queryRaw = vi.fn().mockResolvedValue([]);
    const code = await codeOf(() =>
      caller(role, { $queryRaw }).leaderboard.getTutorLeaderboardData({
        course: "course-1",
      }),
    );
    return { code, filters: filtersOf($queryRaw) };
  };

  it("is for mentors and staff", async () => {
    expect(await load("STUDENT")).toEqual({
      code: "FORBIDDEN",
      filters: undefined,
    });
    expect((await load("MENTOR")).filters).toEqual(["course-1", "MENTOR"]);
    expect((await load("INSTRUCTOR")).filters).toEqual(["course-1"]);
  });
});

describe("agent.attendance.summary", () => {
  const load = async (role: Role) => {
    const findMany = vi.fn().mockResolvedValue([]);
    const code = await codeOf(() =>
      caller(role, {
        class: {
          findUnique: vi
            .fn()
            .mockResolvedValue({ id: "class-1", courseId: "course-1" }),
        },
        attendance: { findMany },
      }).agent.attendance.summary({ classId: "class-1" }),
    );
    return { code, where: whereOf(findMany) };
  };

  it("follows the attendance list permission", async () => {
    expect(await load("STUDENT")).toEqual({
      code: "FORBIDDEN",
      where: undefined,
    });
    expect((await load("MENTOR")).where).toEqual({
      classId: "class-1",
      user: {
        enrolledUsers: {
          some: { courseId: "course-1", mentorUsername: "MENTOR" },
        },
      },
    });
    expect((await load("INSTRUCTOR")).where).toEqual({ classId: "class-1" });
  });
});

describe("agent.assignments.get", () => {
  it.each<[Role, object]>([
    ["STUDENT", { visibility: "VISIBLE" }],
    ["MENTOR", {}],
    ["INSTRUCTOR", {}],
  ])("lists test cases for %s", async (role, where) => {
    const findUnique = vi.fn().mockResolvedValue({
      id: "assignment-1",
      courseId: "course-1",
      course: COURSE,
      class: null,
      testCases: [],
      _count: { submissions: 0 },
    });
    await caller(role, { attachment: { findUnique } }).agent.assignments.get({
      assignmentId: "assignment-1",
    });
    expect(findUnique.mock.lastCall?.[0]).toMatchObject({
      include: { testCases: { where } },
    });
  });
});

describe("course people", () => {
  it("lists mentors to mentors and staff", async () => {
    const db = { user: { findMany: vi.fn().mockResolvedValue([]) } };
    const load = (role: Role) =>
      codeOf(() =>
        caller(role, db).statistics.getAllMentors({ courseId: "course-1" }),
      );
    expect(await load("STUDENT")).toBe("FORBIDDEN");
    expect(await load("MENTOR")).toBe("OK");
    expect(await load("INSTRUCTOR")).toBe("OK");
  });

  it.each(ROLES)("selects card fields for %s", async (role) => {
    const findMany = vi.fn().mockResolvedValue([]);
    await caller(role, { course: { findMany } }).courses.getEnrolledCourses();
    const { include } = findMany.mock.lastCall?.[0] as {
      include: Record<string, { select: object }>;
    };
    for (const relation of ["createdBy", "courseAdmins"]) {
      expect(Object.keys(include[relation]!.select).sort()).toEqual([
        "createdAt",
        "email",
        "id",
        "image",
        "name",
        "role",
        "updatedAt",
        "username",
      ]);
    }
  });
});
