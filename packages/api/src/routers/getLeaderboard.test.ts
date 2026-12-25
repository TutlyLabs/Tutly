import { TRPCError } from "@trpc/server";
import { describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@tutly/auth/session";
import type { Role } from "@tutly/db/browser";
import { Prisma } from "@tutly/db/client";

import type { TRPCContext } from "../trpc";
import { createCallerFactory } from "../trpc";
import { leaderboardRouter } from "./getLeaderboard";

vi.mock("@tutly/db", () => ({ db: {} }));

const MENTORS: Record<string, string | null> = {
  "course-1": "mentor-a",
  "course-2": "mentor-b",
  "course-3": null,
};

function setup(role: Role) {
  const queryRaw = vi
    .fn<
      (
        strings: TemplateStringsArray,
        ...values: unknown[]
      ) => Promise<unknown[]>
    >()
    .mockResolvedValue([]);
  const db = {
    $queryRaw: queryRaw,
    course: {
      findUnique: vi.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve({
          id: where.id,
          createdById: "someone",
          courseAdmins: [],
        }),
      ),
    },
    enrolledUsers: {
      count: vi.fn().mockResolvedValue(1),
      findFirst: vi.fn(({ where }: { where: { courseId: string } }) => {
        const mentorUsername = MENTORS[where.courseId];
        return Promise.resolve(mentorUsername ? { mentorUsername } : null);
      }),
      findMany: vi.fn().mockResolvedValue(
        Object.entries(MENTORS).map(([id, mentorUsername]) => ({
          mentorUsername,
          course: { id, title: id, isPublished: true },
        })),
      ),
    },
  };
  const user = {
    id: "user-1",
    username: "alice",
    role,
    organizationId: "org-1",
    adminForCourses: [],
  } as unknown as SessionUser;
  const caller = createCallerFactory(leaderboardRouter)({
    db,
    session: { user, session: {} },
    headers: new Headers(),
  } as unknown as TRPCContext);

  const parameters = () => {
    const [strings, ...values] = queryRaw.mock.calls[0]!;
    return Prisma.sql(strings, ...(values as Prisma.Sql[])).values;
  };
  return { caller, queryRaw, parameters };
}

describe("group ranking", () => {
  it.each([
    ["course-1", "mentor-a", "mentor-b"],
    ["course-2", "mentor-b", "mentor-a"],
  ])("ranks %s within %s's group", async (courseId, mentor, other) => {
    const { caller, parameters } = setup("STUDENT");
    const result = await caller.getGroupRanking({ courseId });
    expect(result.mentorUsername).toBe(mentor);
    expect(parameters()).toEqual(
      expect.arrayContaining([courseId, mentor, "org-1"]),
    );
    expect(parameters()).not.toContain(other);
  });

  it("returns no group for a student without a mentor", async () => {
    const { caller, queryRaw } = setup("STUDENT");
    const result = await caller.getGroupRanking({ courseId: "course-3" });
    expect(result).toMatchObject({ mentorUsername: null, items: [], total: 0 });
    expect(
      await caller.getStanding({ courseId: "course-3", since: new Date() }),
    ).toBeNull();
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it("scopes each course to its own mentor for installed apps", async () => {
    const { caller, parameters } = setup("STUDENT");
    await caller.getLeaderboardData();
    const scoped = parameters().filter((value) =>
      /^(course|mentor)-/.test(String(value)),
    );
    expect(scoped).toEqual(["course-1", "mentor-a", "course-2", "mentor-b"]);
  });
});

describe("course ranking", () => {
  it("is refused for students", async () => {
    const { caller, queryRaw } = setup("STUDENT");
    await expect(
      caller.getCourseRanking({ courseId: "course-1" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it("keeps a mentor on their own mentees", async () => {
    const { caller, parameters } = setup("MENTOR");
    await caller.getCourseRanking({
      courseId: "course-1",
      mentorUsername: "mentor-b",
    });
    expect(parameters()).toContain("alice");
    expect(parameters()).not.toContain("mentor-b");
  });

  it("refuses pages over the maximum size", async () => {
    const { caller, queryRaw } = setup("INSTRUCTOR");
    await expect(
      caller.getCourseRanking({ courseId: "course-1", limit: 101 }),
    ).rejects.toThrow(TRPCError);
    expect(queryRaw).not.toHaveBeenCalled();
  });
});
