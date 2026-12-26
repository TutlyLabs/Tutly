import { TRPCError } from "@trpc/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@tutly/auth/session";
import type { Role } from "@tutly/db/browser";

import type { SessionContext, TRPCContext } from "../trpc";
import { createCallerFactory } from "../trpc";
import { featuresRouter } from "./features";

vi.mock("@tutly/db", () => ({ db: {} }));
const { recordAct } = vi.hoisted(() => ({ recordAct: vi.fn() }));
vi.mock("../lib/engagement/record-act", () => ({ recordAct }));

beforeEach(() => {
  recordAct.mockReset();
});

const feature = "engagement.league" as const;

function setup(role: Role, { owner = "someone", released = true } = {}) {
  const db = {
    course: {
      findUnique: vi.fn().mockResolvedValue({
        id: "course-1",
        createdById: owner,
        createdBy: { organizationId: "org-2" },
        courseAdmins: [],
      }),
      findMany: vi.fn().mockResolvedValue([{ id: "course-1" }, { id: "c2" }]),
    },
    featureFlag: {
      findMany: vi.fn().mockResolvedValue([
        {
          key: feature,
          enabled: true,
          allowedRoles: [],
          courseIds: ["course-1"],
          organizationIds: [],
        },
      ]),
      upsert: vi.fn(),
    },
    $queryRaw: vi.fn().mockResolvedValue(
      released
        ? [
            { key: feature, isOn: false },
            { key: "engagement.points", isOn: true },
          ]
        : [],
    ),
    $executeRaw: vi.fn(),
    $transaction: (work: (tx: unknown) => unknown): unknown => work(db),
  };
  const api = createCallerFactory(featuresRouter)({
    db: db as unknown as TRPCContext["db"],
    session: {
      user: {
        id: "user-1",
        username: "ONE",
        role,
        organizationId: "org-1",
        adminForCourses: [],
      } as unknown as SessionUser,
      session: {},
    } as unknown as SessionContext,
    token: null,
    source: "test",
    headers: new Headers(),
    authMethod: "session",
  });
  return { api, db };
}

const codeOf = (call: Promise<unknown>) =>
  call.then(
    () => "OK",
    (error: unknown) =>
      error instanceof TRPCError ? error.code : String(error),
  );

describe("features", () => {
  it("lists what is on in each of my courses", async () => {
    expect(await setup("STUDENT").api.mine()).toEqual([
      { courseId: "course-1", features: [feature] },
      { courseId: "c2", features: [] },
    ]);
  });

  it("are switched by the staff of a course, once released", async () => {
    const input = { feature, courseId: "course-1", on: true };
    const mine = { owner: "user-1" };
    expect(await codeOf(setup("INSTRUCTOR", mine).api.set(input))).toBe("OK");
    expect(recordAct).toHaveBeenCalledOnce();

    for (const [role, options, expected] of [
      ["STUDENT", mine, "FORBIDDEN"],
      ["MENTOR", mine, "FORBIDDEN"],
      ["INSTRUCTOR", {}, "NOT_FOUND"],
      ["INSTRUCTOR", { ...mine, released: false }, "NOT_FOUND"],
    ] as const)
      expect(await codeOf(setup(role, options).api.set(input))).toBe(expected);
    expect(recordAct).toHaveBeenCalledOnce();
  });

  it("are switched for an organisation by its admin", async () => {
    const input = { feature, on: true };
    expect(await codeOf(setup("INSTRUCTOR").api.set(input))).toBe("FORBIDDEN");
    expect(await codeOf(setup("ADMIN").api.set(input))).toBe("OK");
    expect(recordAct).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
      type: "feature.switchedOn",
      feature,
      courseId: null,
      organizationId: "org-1",
    });
  });

  it("say nothing when switched off", async () => {
    await setup("ADMIN").api.set({ feature, on: false });
    await setup("SUPER_ADMIN").api.release({ feature, enabled: false });
    expect(recordAct).not.toHaveBeenCalled();
  });

  it("are released by a super admin only", async () => {
    const input = { feature, enabled: true };
    expect(await codeOf(setup("ADMIN").api.release(input))).toBe("FORBIDDEN");
    const { api, db } = setup("SUPER_ADMIN");
    expect(await codeOf(api.release(input))).toBe("OK");
    expect(db.featureFlag.upsert).toHaveBeenCalledOnce();
  });
});
