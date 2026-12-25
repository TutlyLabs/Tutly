import { TRPCError } from "@trpc/server";
import { describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@tutly/auth/session";
import type { Role } from "@tutly/db/browser";

import type { SessionContext, TRPCContext } from "../trpc";
import { usersRouter } from "../routers/users";
import { createCallerFactory } from "../trpc";
import { userTableFilters, userTableSort } from "./user-management";

vi.mock("@tutly/db", () => ({ db: {} }));

const user = (role: Role, id = "caller") =>
  ({
    id,
    username: id.toUpperCase(),
    role,
    organizationId: "org-a",
    organization: { id: "org-a" },
    adminForCourses: [],
  }) as unknown as SessionUser;

function caller(sessionUser: SessionUser | null, db: unknown) {
  return createCallerFactory(usersRouter)({
    db: db as TRPCContext["db"],
    session: sessionUser
      ? ({ user: sessionUser, session: {} } as unknown as SessionContext)
      : null,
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

describe("account management", () => {
  function makeDb(targetRole: Role, targetId = "target") {
    const target = {
      id: targetId,
      username: "TARGET",
      role: targetRole,
      organizationId: "org-a",
      disabledAt: null,
    };
    const db = {
      user: {
        findUnique: vi.fn().mockResolvedValue(target),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ _count: {} }),
        findMany: vi
          .fn()
          .mockResolvedValue([{ ...target, email: "t@example.com" }]),
        update: vi.fn().mockResolvedValue(target),
        delete: vi.fn().mockResolvedValue(target),
      },
      account: {
        findFirst: vi.fn().mockResolvedValue({ id: "account-1" }),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      session: { deleteMany: vi.fn() },
      submission: { count: vi.fn().mockResolvedValue(0) },
      $transaction: (run: (tx: unknown) => unknown) => run(db),
    };
    return db;
  }

  const actions = {
    updateUser: (c: ReturnType<typeof caller>) =>
      c.updateUser({
        id: "target",
        name: "T",
        username: "TARGET",
        email: "t@example.com",
        role: "STUDENT",
      }),
    deleteUser: (c: ReturnType<typeof caller>) =>
      c.deleteUser({ id: "target" }),
    disableUser: (c: ReturnType<typeof caller>) =>
      c.disableUser({ id: "target" }),
    instructor_resetPassword: (c: ReturnType<typeof caller>) =>
      c.instructor_resetPassword({
        email: "t@example.com",
        newPassword: "new-password",
      }),
  };

  describe.each(Object.entries(actions))("%s", (_name, run) => {
    it.each<[Role, Role, string]>([
      ["INSTRUCTOR", "STUDENT", "OK"],
      ["INSTRUCTOR", "MENTOR", "OK"],
      ["INSTRUCTOR", "ADMIN", "FORBIDDEN"],
      ["INSTRUCTOR", "SUPER_ADMIN", "FORBIDDEN"],
      ["ADMIN", "SUPER_ADMIN", "FORBIDDEN"],
      ["SUPER_ADMIN", "ADMIN", "OK"],
    ])("%s on %s: %s", async (actor, target, expected) => {
      const db = makeDb(target);
      expect(await codeOf(() => run(caller(user(actor), db)))).toBe(expected);
      if (expected === "FORBIDDEN") {
        expect(db.user.update).not.toHaveBeenCalled();
        expect(db.user.delete).not.toHaveBeenCalled();
        expect(db.account.update).not.toHaveBeenCalled();
      }
    });
  });

  it("applies the same rule to imported rows", async () => {
    const row = {
      name: "T",
      username: "TARGET",
      email: "t@example.com",
      role: "STUDENT" as const,
      password: "new-password",
    };
    const db = makeDb("SUPER_ADMIN");
    expect(
      await codeOf(() => caller(user("INSTRUCTOR"), db).bulkUpsert([row])),
    ).toBe("FORBIDDEN");
    expect(db.account.updateMany).not.toHaveBeenCalled();
  });

  it("signs the user out after a staff password reset", async () => {
    const db = makeDb("STUDENT");
    await actions.instructor_resetPassword(caller(user("INSTRUCTOR"), db));
    expect(db.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: "target" },
    });
  });
});

describe("table filters", () => {
  it("accepts the columns the tables offer", () => {
    expect(
      userTableFilters([
        "name:contains:ali",
        "email:endsWith:@example.com",
        "username:equals:ALICE",
        "role:equals:MENTOR",
      ]),
    ).toEqual([
      { name: { contains: "ali", mode: "insensitive" } },
      { email: { endsWith: "@example.com", mode: "insensitive" } },
      { username: "ALICE" },
      { role: { in: ["MENTOR"] } },
    ]);
  });

  it("ignores anything else", () => {
    expect(
      userTableFilters([
        "organizationId:equals:org-b",
        "oneTimePassword:startsWith:a",
        "OR:equals:x",
        "constructor:equals:x",
        "name:unknown:x",
        "name:contains",
      ]),
    ).toEqual([]);
    expect(userTableFilters(["role:equals:ADMIN"])).toEqual([
      { role: { in: [] } },
    ]);
  });

  it("sorts by known columns only", () => {
    expect(userTableSort("email", "desc")).toEqual({ email: "desc" });
    expect(userTableSort("oneTimePassword", "sideways")).toEqual({
      name: "asc",
    });
  });

  it.each<Role>(["INSTRUCTOR", "MENTOR"])(
    "keeps the base scope for %s",
    async (role) => {
      const list = () => ({
        count: vi.fn().mockResolvedValue(0),
        findMany: vi.fn().mockResolvedValue([]),
      });
      const db = { user: list(), enrolledUsers: list(), course: list() };
      await caller(user(role), db).getTutorManageUsersData({
        filter: ["organizationId:equals:org-b", "mentorUsername:equals:OTHER"],
      });
      const where =
        role === "INSTRUCTOR"
          ? {
              role: { in: ["STUDENT", "MENTOR"] },
              organizationId: "org-a",
              AND: [],
            }
          : { enrolledUsers: { some: { mentorUsername: "CALLER" } }, AND: [] };
      for (const query of [db.user.count, db.user.findMany]) {
        const input = query.mock.calls[0]?.[0] as { where: unknown };
        expect(input.where).toEqual(where);
      }
    },
  );
});

describe("getPublicProfile", () => {
  const profile = {
    headline: "Hi",
    academicDetails: { college: "C", branch: "B", cgpa: "9", rollNumber: "42" },
    address: { city: "X", state: "Y", street: "1 Road" },
    metadata: { projects: [{ title: "P" }], other: true },
    dateOfBirth: new Date("2000-01-01"),
    gender: "F",
  };
  const db = {
    user: {
      findUnique: vi.fn().mockResolvedValue({
        id: "owner",
        username: "OWNER",
        role: "STUDENT",
        organizationId: "org-a",
        isProfilePublic: true,
        profile,
        enrolledUsers: [],
      }),
    },
    $queryRaw: vi.fn().mockResolvedValue([]),
    attendance: { groupBy: vi.fn().mockResolvedValue([]) },
  };
  const load = async (viewer: SessionUser | null) => {
    const result = await caller(viewer, db).getPublicProfile({
      username: "OWNER",
    });
    if (!result || "isPrivate" in result) throw new Error("expected a profile");
    return result;
  };

  it("hides unknown, private and disabled behind one answer", async () => {
    const hidden = { isPrivate: true } as const;
    const base = {
      id: "owner",
      username: "OWNER",
      role: "STUDENT",
      organizationId: "org-a",
      isProfilePublic: true,
      disabledAt: null,
      profile,
      enrolledUsers: [],
    };
    const cases = [
      null,
      { ...base, isProfilePublic: false },
      { ...base, disabledAt: new Date() },
    ];
    for (const row of cases) {
      const scoped = {
        ...db,
        user: { findUnique: vi.fn().mockResolvedValue(row) },
      };
      const result = await caller(null, scoped).getPublicProfile({
        username: "OWNER",
      });
      expect(result).toEqual(hidden);
    }
  });

  it("shows visitors only what the page displays", async () => {
    const result = await load(null);
    expect(result).not.toHaveProperty("organizationId");
    expect(result.id).toBe("");
    expect(result.stats).toBeNull();
    expect(db.attendance.groupBy).not.toHaveBeenCalled();
    expect(result.profile).toEqual({
      headline: "Hi",
      academicDetails: { college: "C", branch: "B" },
      address: { city: "X", state: "Y" },
      metadata: { projects: [{ title: "P" }] },
      dateOfBirth: null,
      gender: null,
    });
  });

  it("adds academics and stats for staff of the organisation", async () => {
    const result = await load(user("INSTRUCTOR"));
    expect(result.stats).not.toBeNull();
    expect(result.profile?.academicDetails).toEqual(profile.academicDetails);
    expect(result.profile?.dateOfBirth).toBeNull();
  });

  it("returns everything to the owner", async () => {
    const result = await load(user("STUDENT", "owner"));
    expect(result.id).toBe("owner");
    expect(result.profile).toEqual(profile);
  });
});
