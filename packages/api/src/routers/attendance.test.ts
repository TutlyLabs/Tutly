import { TRPCError } from "@trpc/server";
import { describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@tutly/auth/session";
import type { Role } from "@tutly/db/browser";

import type { SessionContext, TRPCContext } from "../trpc";
import { createCallerFactory } from "../trpc";
import { attendanceRouter } from "./attendance";

vi.mock("@tutly/db", () => ({ db: {} }));

const ORG = "org-1";
const COURSE = "course-1";
const RECORD = { id: "att-1", classId: "class-1", username: "21CS001" };

function user(
  role: Role,
  overrides: Record<string, unknown> = {},
): SessionUser {
  return {
    id: "user-1",
    username: "INSTR",
    role,
    organizationId: ORG,
    adminForCourses: [],
    ...overrides,
  } as unknown as SessionUser;
}

function makeDb(
  opts: {
    enrolled?: number;
    existing?: number;
    userOrgs?: Record<string, string | null>;
    courseCreator?: string;
  } = {},
) {
  const userOrgs = opts.userOrgs ?? { "21CS001": ORG, "21CS002": ORG };
  return {
    attendance: {
      findUnique: vi.fn().mockResolvedValue(RECORD),
      count: vi.fn().mockResolvedValue(opts.existing ?? 0),
      update: vi
        .fn()
        .mockImplementation(({ data }: { data: { username: string } }) =>
          Promise.resolve({ ...RECORD, username: data.username }),
        ),
      delete: vi.fn().mockResolvedValue(RECORD),
    },
    class: {
      findUnique: vi
        .fn()
        .mockResolvedValue({ id: RECORD.classId, courseId: COURSE }),
    },
    course: {
      findUnique: vi.fn().mockResolvedValue({
        id: COURSE,
        createdById: opts.courseCreator ?? "user-1",
        courseAdmins: [],
      }),
    },
    user: {
      findUnique: vi.fn(({ where }: { where: { username: string } }) => {
        if (!(where.username in userOrgs)) return Promise.resolve(null);
        return Promise.resolve({
          id: `id-${where.username}`,
          username: where.username,
          role: "STUDENT",
          organizationId: userOrgs[where.username],
        });
      }),
    },
    enrolledUsers: {
      count: vi.fn().mockResolvedValue(opts.enrolled ?? 1),
    },
  };
}

function caller(sessionUser: SessionUser, db: ReturnType<typeof makeDb>) {
  const ctx: TRPCContext = {
    db: db as unknown as TRPCContext["db"],
    session: { user: sessionUser, session: {} } as unknown as SessionContext,
    token: null,
    source: "test",
    headers: new Headers(),
    authMethod: "session",
  };
  return createCallerFactory(attendanceRouter)(ctx);
}

async function codeOf(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (error) {
    return error instanceof TRPCError ? error.code : "NOT_A_TRPC_ERROR";
  }
  return "NO_ERROR";
}

describe("attendance.updateAttendanceRecord", () => {
  it("changes only the username on the selected record", async () => {
    const db = makeDb();
    const result = await caller(user("INSTRUCTOR"), db).updateAttendanceRecord({
      id: RECORD.id,
      username: "21CS002",
    });

    expect(result.username).toBe("21CS002");
    expect(db.attendance.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: RECORD.id },
        data: { username: "21CS002" },
      }),
    );
  });

  it("rejects roles without attendance:create", async () => {
    const db = makeDb();
    expect(
      await codeOf(() =>
        caller(user("MENTOR"), db).updateAttendanceRecord({
          id: RECORD.id,
          username: "21CS002",
        }),
      ),
    ).toBe("FORBIDDEN");
    expect(db.attendance.update).not.toHaveBeenCalled();
  });

  it("rejects a username not enrolled in the course", async () => {
    const db = makeDb({ enrolled: 0 });
    expect(
      await codeOf(() =>
        caller(user("INSTRUCTOR"), db).updateAttendanceRecord({
          id: RECORD.id,
          username: "21CS002",
        }),
      ),
    ).toBe("BAD_REQUEST");
    expect(db.attendance.update).not.toHaveBeenCalled();
  });

  it("rejects a username that already has attendance for the class", async () => {
    const db = makeDb({ existing: 1 });
    expect(
      await codeOf(() =>
        caller(user("INSTRUCTOR"), db).updateAttendanceRecord({
          id: RECORD.id,
          username: "21CS002",
        }),
      ),
    ).toBe("CONFLICT");
    expect(db.attendance.update).not.toHaveBeenCalled();
  });

  it("hides records belonging to another organization", async () => {
    const db = makeDb({ userOrgs: { "21CS001": "org-2", "21CS002": ORG } });
    expect(
      await codeOf(() =>
        caller(user("INSTRUCTOR"), db).updateAttendanceRecord({
          id: RECORD.id,
          username: "21CS002",
        }),
      ),
    ).toBe("NOT_FOUND");
    expect(db.attendance.update).not.toHaveBeenCalled();
  });
});

describe("attendance.deleteAttendanceRecord", () => {
  it("deletes the record for a course manager", async () => {
    const db = makeDb();
    await caller(user("INSTRUCTOR"), db).deleteAttendanceRecord({
      id: RECORD.id,
    });
    expect(db.attendance.delete).toHaveBeenCalledWith({
      where: { id: RECORD.id },
    });
  });

  it("rejects mentors", async () => {
    const db = makeDb();
    expect(
      await codeOf(() =>
        caller(user("MENTOR"), db).deleteAttendanceRecord({ id: RECORD.id }),
      ),
    ).toBe("FORBIDDEN");
    expect(db.attendance.delete).not.toHaveBeenCalled();
  });
});
