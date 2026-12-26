import { TRPCError } from "@trpc/server";
import { describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@tutly/auth/session";
import type { Role } from "@tutly/db/browser";

import type { SessionContext, TRPCContext } from "../../trpc";
import { agentRouter } from ".";
import { createCallerFactory } from "../../trpc";

vi.mock("@tutly/db", () => ({ db: {} }));

const ORG = "org-1";
const COURSE = "course-1";
const OWNER = "owner-1";

function user(
  role: Role,
  overrides: Record<string, unknown> = {},
): SessionUser {
  return {
    id: OWNER,
    username: "OWNER",
    name: "Owner",
    role,
    organizationId: ORG,
    organization: { id: ORG, name: "Acme" },
    adminForCourses: [],
    ...overrides,
  } as unknown as SessionUser;
}

const courseAdmin = (role: Role = "INSTRUCTOR") =>
  user(role, {
    id: "admin-1",
    username: "ADMIN1",
    adminForCourses: [{ id: COURSE }],
  });

function makeDb() {
  const course = {
    id: COURSE,
    title: "DSA",
    createdById: OWNER,
    createdBy: { organizationId: ORG },
    courseAdmins: [{ id: "admin-1" }],
    _count: {
      classes: 3,
      attachments: 2,
      enrolledUsers: 10,
      doubts: 1,
      ScheduleEvent: 0,
      chatGroups: 1,
    },
  };
  return {
    course: {
      findUnique: vi.fn().mockResolvedValue(course),
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn().mockResolvedValue({
        id: "course-new",
        title: "New",
        isPublished: false,
        image: null,
      }),
      update: vi.fn().mockResolvedValue({
        id: COURSE,
        title: "Renamed",
        isPublished: true,
        image: null,
      }),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    enrolledUsers: { count: vi.fn().mockResolvedValue(0) },
  };
}

function makeCtx(sessionUser: SessionUser | null, db: unknown): TRPCContext {
  const session = sessionUser
    ? ({ user: sessionUser, session: {} } as unknown as SessionContext)
    : null;
  return {
    db: db as TRPCContext["db"],
    session,
    token: null,
    source: "test",
    headers: new Headers(),
    authMethod: "api-key",
  };
}

const caller = (sessionUser: SessionUser | null, db = makeDb()) =>
  createCallerFactory(agentRouter)(makeCtx(sessionUser, db));

async function codeOf(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (error) {
    return error instanceof TRPCError ? error.code : "NOT_A_TRPC_ERROR";
  }
  return "NO_ERROR";
}

describe("agent.courses.upsert create", () => {
  it.each<Role>(["INSTRUCTOR", "ADMIN"])(
    "lets %s create and auto-enrols them",
    async (role) => {
      const db = makeDb();
      const result = await caller(user(role), db).courses.upsert({
        title: "New",
        dryRun: false,
      });

      expect(result.action).toBe("create");
      expect(db.course.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          createdById: OWNER,
          enrolledUsers: { create: { username: "OWNER" } },
        }) as unknown,
      });
    },
  );

  it.each<Role>(["SUPER_ADMIN", "MENTOR", "STUDENT"])(
    "denies %s, matching the web create rule",
    async (role) => {
      const db = makeDb();
      expect(
        await codeOf(() =>
          caller(user(role), db).courses.upsert({ title: "New", dryRun: true }),
        ),
      ).toBe("FORBIDDEN");
      expect(db.course.create).not.toHaveBeenCalled();
    },
  );

  it("rejects an unauthenticated caller", async () => {
    expect(
      await codeOf(() => caller(null).courses.upsert({ title: "New" })),
    ).toBe("UNAUTHORIZED");
  });
});

describe("agent.courses.upsert update", () => {
  it("lets the owner update", async () => {
    const db = makeDb();
    const result = await caller(user("INSTRUCTOR"), db).courses.upsert({
      courseId: COURSE,
      title: "Renamed",
      isPublished: true,
    });

    expect(result.action).toBe("update");
    expect(db.course.update).toHaveBeenCalledWith({
      where: { id: COURSE },
      data: { title: "Renamed", isPublished: true },
    });
  });

  it("lets a course admin update", async () => {
    const result = await caller(courseAdmin()).courses.upsert({
      courseId: COURSE,
      title: "Renamed",
      dryRun: true,
    });
    expect(result.action).toBe("update");
  });

  it("denies a mentor", async () => {
    const db = makeDb();
    expect(
      await codeOf(() =>
        caller(user("MENTOR", { id: "mentor-1" }), db).courses.upsert({
          courseId: COURSE,
          title: "Renamed",
        }),
      ),
    ).toBe("FORBIDDEN");
    expect(db.course.update).not.toHaveBeenCalled();
  });

  it("hides a missing course as NOT_FOUND", async () => {
    const db = makeDb();
    db.course.findUnique.mockResolvedValue(null);
    expect(
      await codeOf(() =>
        caller(user("INSTRUCTOR"), db).courses.upsert({
          courseId: "missing",
          title: "Renamed",
        }),
      ),
    ).toBe("NOT_FOUND");
  });
});

describe("agent.courses.delete", () => {
  it("previews detached records without deleting", async () => {
    const db = makeDb();
    const result = await caller(user("INSTRUCTOR"), db).courses.delete({
      courseId: COURSE,
      dryRun: true,
    });

    expect(result.dryRun).toBe(true);
    expect(result.impact.detached).toEqual({
      classes: 3,
      assignments: 2,
      enrollments: 10,
      doubts: 1,
      scheduleEvents: 0,
      chatGroups: 1,
    });
    expect(db.course.deleteMany).not.toHaveBeenCalled();
  });

  it("lets the creating instructor delete, scoped to them", async () => {
    const db = makeDb();
    const result = await caller(user("INSTRUCTOR"), db).courses.delete({
      courseId: COURSE,
    });

    expect(result.dryRun).toBe(false);
    expect(db.course.deleteMany).toHaveBeenCalledWith({
      where: { id: COURSE, OR: [{ createdById: OWNER }] },
    });
  });

  it("lets the admin of the college delete, scoped to the college", async () => {
    const db = makeDb();
    await caller(user("ADMIN", { id: "head-1" }), db).courses.delete({
      courseId: COURSE,
    });

    expect(db.course.deleteMany).toHaveBeenCalledWith({
      where: {
        id: COURSE,
        OR: [{ createdById: "head-1" }, { createdBy: { organizationId: ORG } }],
      },
    });
  });

  it.each(["org-2", null])(
    "hides the course from an admin of %s",
    async (organizationId) => {
      const db = makeDb();
      expect(
        await codeOf(() =>
          caller(
            user("ADMIN", { id: "head-2", organizationId }),
            db,
          ).courses.delete({ courseId: COURSE }),
        ),
      ).toBe("NOT_FOUND");
      expect(db.course.deleteMany).not.toHaveBeenCalled();
    },
  );

  it("denies a course admin who did not create the course", async () => {
    const db = makeDb();
    expect(
      await codeOf(() =>
        caller(courseAdmin(), db).courses.delete({ courseId: COURSE }),
      ),
    ).toBe("NOT_FOUND");
    expect(db.course.deleteMany).not.toHaveBeenCalled();
  });

  it.each<Role>(["SUPER_ADMIN", "MENTOR", "STUDENT"])(
    "denies %s even as the recorded creator",
    async (role) => {
      const db = makeDb();
      expect(
        await codeOf(() =>
          caller(user(role), db).courses.delete({
            courseId: COURSE,
            dryRun: true,
          }),
        ),
      ).toBe("FORBIDDEN");
      expect(db.course.deleteMany).not.toHaveBeenCalled();
    },
  );

  it("reports NOT_FOUND if the course vanished before the delete", async () => {
    const db = makeDb();
    db.course.deleteMany.mockResolvedValue({ count: 0 });
    expect(
      await codeOf(() =>
        caller(user("INSTRUCTOR"), db).courses.delete({ courseId: COURSE }),
      ),
    ).toBe("NOT_FOUND");
  });
});
