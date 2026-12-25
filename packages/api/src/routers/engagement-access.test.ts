import { TRPCError } from "@trpc/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@tutly/auth/session";
import type { Role } from "@tutly/db/browser";
import { ENGAGEMENT_FEATURES } from "@tutly/utils/engagement";

import type { SessionContext, TRPCContext } from "../trpc";
import { appRouter, createCaller } from "../root";

vi.mock("@tutly/db", () => ({ db: {} }));
const { recordAct } = vi.hoisted(() => ({ recordAct: vi.fn() }));
vi.mock("../lib/engagement/record-act", () => ({ recordAct }));

beforeEach(() => {
  recordAct.mockReset();
});

const ROUTERS = [
  "achievements",
  "classPage",
  "classQuestions",
  "engagement",
  "examPlan",
  "features",
  "league",
  "live",
  "look",
  "mentorDesk",
  "recap",
  "today",
  "transcripts",
];

const procedures = Object.keys(appRouter._def.procedures).filter((path) =>
  ROUTERS.includes(path.split(".")[0] ?? ""),
);
/** Not tied to one feature; each says why where it is declared. */
const UNGATED = [
  "achievements.checkCertificate",
  "engagement.settings",
  "engagement.updateSettings",
];
/** Belong to a course, and work with every feature off. */
const ALWAYS_ON: string[] = [];
/** What the checks in front of a handler answer; a handler may say anything. */
const REFUSED =
  /^UNAUTHORIZED|not switched on|do not have permission|(Course|Class) not found/;
const inCourse = procedures.filter(
  (path) => !path.startsWith("features.") && !UNGATED.includes(path),
);
const gated = inCourse.filter((path) => !ALWAYS_ON.includes(path));

interface World {
  role?: Role;
  signedIn?: boolean;
  enrolled?: boolean;
  courseOwner?: string;
  /** The course has every released feature on. */
  on?: boolean;
  released?: boolean;
}

function setup(world: World = {}) {
  const { role = "STUDENT", signedIn = true, enrolled = true } = world;
  const user = {
    id: "user-1",
    username: "ONE",
    role,
    organizationId: "org-1",
    adminForCourses: [],
  } as unknown as SessionUser;
  const flags = ENGAGEMENT_FEATURES.map((key) => ({
    id: `flag:${key}`,
    key,
    enabled: true,
    allowedRoles: [],
    scopes: world.on
      ? [{ courseId: "course-1", organizationId: null, enabled: true }]
      : [],
  }));
  const db = {
    course: {
      findUnique: vi.fn().mockResolvedValue({
        id: "course-1",
        createdById: world.courseOwner ?? "someone",
        createdBy: { organizationId: "org-1" },
        courseAdmins: [],
      }),
      findMany: vi.fn().mockResolvedValue(enrolled ? [{ id: "course-1" }] : []),
    },
    class: {
      findUnique: vi
        .fn()
        .mockResolvedValue({ id: "class-1", courseId: "course-1" }),
    },
    enrolledUsers: { count: vi.fn().mockResolvedValue(enrolled ? 1 : 0) },
    featureFlag: {
      findMany: vi
        .fn()
        .mockResolvedValue(world.released === false ? [] : flags),
      findUnique: vi
        .fn()
        .mockResolvedValue(world.released === false ? null : flags[0]),
      upsert: vi.fn(),
    },
    featureFlagScope: { upsert: vi.fn(), deleteMany: vi.fn() },
  };
  const api = createCaller({
    db: db as unknown as TRPCContext["db"],
    session: (signedIn
      ? { user, session: {} }
      : null) as unknown as SessionContext,
    token: null,
    source: "test",
    headers: new Headers(),
    authMethod: "session",
  });

  const attempt = async (path: string, input: object = {}) => {
    const [router = "", name = ""] = path.split(".");
    const run = (
      api as unknown as Record<
        string,
        Record<string, (input: unknown) => Promise<unknown>>
      >
    )[router]?.[name];
    try {
      await run?.({ courseId: "course-1", classId: "class-1", ...input });
    } catch (error) {
      return error instanceof TRPCError
        ? { code: error.code, text: `${error.code} ${error.message}` }
        : { code: String(error), text: String(error) };
    }
    return { code: "OK", text: "OK" };
  };
  const call = async (path: string, input?: object) =>
    (await attempt(path, input)).code;
  return { api, attempt, call, db };
}

describe("every engagement procedure", () => {
  it("is covered here", () => {
    expect(new Set(procedures.map((path) => path.split(".")[0]))).toEqual(
      new Set(ROUTERS),
    );
    for (const path of [...UNGATED, ...ALWAYS_ON])
      expect(procedures).toContain(path);
  });

  it.each(procedures)("%s needs an account", async (path) => {
    const { call } = setup({ signedIn: false });
    const isPublic = path === "achievements.checkCertificate";
    expect(await call(path)).toBe(isPublic ? "BAD_REQUEST" : "UNAUTHORIZED");
  });

  it.each(gated)("%s is off until switched on", async (path) => {
    for (const released of [false, true]) {
      const { attempt } = setup({ role: "SUPER_ADMIN", released });
      expect((await attempt(path)).text).toMatch(/not switched on/);
    }
  });

  it.each(ALWAYS_ON)("%s works with every feature off", async (path) => {
    const { attempt } = setup({ role: "SUPER_ADMIN", released: false });
    expect((await attempt(path)).text).not.toMatch(REFUSED);
  });

  it.each(gated)("%s is reachable once on", async (path) => {
    const { attempt } = setup({ role: "SUPER_ADMIN", on: true });
    expect((await attempt(path)).text).not.toMatch(REFUSED);
  });

  it.each(inCourse)("%s is closed to outsiders", async (path) => {
    const { attempt } = setup({ enrolled: false, on: true });
    expect((await attempt(path)).text).toMatch(REFUSED);
  });
});

describe("staff-only procedures", () => {
  it.each([
    "engagement.adjustPoints",
    "live.startPoll",
    "live.confirmAttendance",
    "recap.save",
    "mentorDesk.list",
    "mentorDesk.courseHealth",
    "achievements.giveBadge",
    "achievements.takeBack",
    "achievements.issueCertificate",
    "league.audit",
    "classPage.setChapters",
    "transcripts.update",
  ])("%s refuses a student", async (path) => {
    expect(await setup({ on: true }).call(path)).toBe("FORBIDDEN");
  });

  it("let a mentor moderate class questions but not host a class", async () => {
    const { attempt } = setup({ role: "MENTOR", on: true });
    expect((await attempt("classQuestions.hide")).text).not.toMatch(REFUSED);
    expect((await attempt("live.startPoll")).text).toMatch(REFUSED);
  });
});

describe("features", () => {
  const feature = "engagement.league";

  it("lists what is on in each course", async () => {
    expect(await setup().api.features.mine()).toEqual([
      { courseId: "course-1", features: [] },
    ]);
    expect(await setup({ on: true }).api.features.mine()).toEqual([
      { courseId: "course-1", features: [...ENGAGEMENT_FEATURES] },
    ]);
  });

  it("are switched on by course staff, once released", async () => {
    const { call, db } = setup({ role: "INSTRUCTOR", courseOwner: "user-1" });
    const input = { feature, state: "on" };
    expect(await call("features.set", input)).toBe("OK");
    expect(db.featureFlagScope.upsert).toHaveBeenCalledOnce();

    const unreleased = setup({ role: "INSTRUCTOR", released: false });
    expect(await unreleased.call("features.set", input)).toBe("NOT_FOUND");
    const student = setup();
    expect(await student.call("features.set", input)).toBe("FORBIDDEN");
  });

  it("are switched for a whole organisation by its admin only", async () => {
    const input = { courseId: undefined, feature, state: "off" };
    const instructor = setup({ role: "INSTRUCTOR" });
    expect(await instructor.call("features.set", input)).toBe("FORBIDDEN");

    const { call, db } = setup({ role: "ADMIN" });
    expect(await call("features.set", input)).toBe("OK");
    expect(db.featureFlagScope.upsert.mock.calls[0]?.[0]).toMatchObject({
      create: { organizationId: "org-1", enabled: false },
    });
  });

  it("tell the act handler whenever they may have come on", async () => {
    const { call } = setup({ role: "SUPER_ADMIN" });
    const act = { type: "feature.switchedOn", feature };
    const set = (state: string, courseId?: string) =>
      call("features.set", { feature, state, courseId });

    await set("off", "course-1");
    await call("features.release", { feature, enabled: false });
    expect(recordAct).not.toHaveBeenCalled();

    await set("on", "course-1");
    await set("default", "course-1");
    await set("on");
    await call("features.release", { feature, enabled: true });
    expect(
      recordAct.mock.calls.map(([, recorded]) => recorded as unknown),
    ).toEqual([
      { ...act, courseId: "course-1", organizationId: null },
      { ...act, courseId: "course-1", organizationId: null },
      { ...act, courseId: null, organizationId: "org-1" },
      { ...act, courseId: null, organizationId: null },
    ]);
  });

  it("are released by a super admin only", async () => {
    const input = { feature, enabled: true };
    expect(await setup({ role: "ADMIN" }).call("features.release", input)).toBe(
      "FORBIDDEN",
    );
    const { call, db } = setup({ role: "SUPER_ADMIN" });
    expect(await call("features.release", input)).toBe("OK");
    expect(db.featureFlag.upsert).toHaveBeenCalledOnce();
  });
});
