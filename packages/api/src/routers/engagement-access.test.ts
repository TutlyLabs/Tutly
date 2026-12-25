import { TRPCError } from "@trpc/server";
import { describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@tutly/auth/session";
import type { Role } from "@tutly/db/browser";
import { ENGAGEMENT_FEATURES } from "@tutly/utils/engagement";

import type { SessionContext, TRPCContext } from "../trpc";
import { appRouter, createCaller } from "../root";

vi.mock("@tutly/db", () => ({ db: {} }));

const procedures = Object.keys(appRouter._def.procedures).filter((path) =>
  /^(engagement|league)\./.test(path),
);
/** One's own settings can be changed at any time. */
const UNGATED = ["engagement.settings", "engagement.updateSettings"];
const gated = procedures.filter((path) => !UNGATED.includes(path));

/** What the checks in front of a handler answer; a handler may say anything. */
const REFUSED =
  /^UNAUTHORIZED|not switched on|do not have permission|(Course|Class) not found/;

interface World {
  role?: Role;
  signedIn?: boolean;
  enrolled?: boolean;
  /** The course has every released feature on. */
  on?: boolean;
  released?: boolean;
}

/** The checks find what they need; every other read fails, as a promise. */
const databaseWith = (known: Record<string, object>) => {
  const fail = () => Promise.reject(new Error("not part of this test"));
  const model = new Proxy({}, { get: () => fail });
  return new Proxy(known, {
    get: (target, name: string) =>
      target[name]
        ? new Proxy(target[name], {
            get: (own, method: string) =>
              (own as Record<string, unknown>)[method] ?? fail,
          })
        : name.startsWith("$")
          ? fail
          : model,
  });
};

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
    key,
    enabled: true,
    allowedRoles: [],
    courseIds: world.on ? ["course-1"] : [],
    organizationIds: [],
  }));
  const db = databaseWith({
    course: {
      findUnique: () =>
        Promise.resolve({
          id: "course-1",
          createdById: "someone",
          createdBy: { organizationId: "org-1" },
          courseAdmins: [],
        }),
      findMany: () => Promise.resolve(enrolled ? [{ id: "course-1" }] : []),
    },
    class: {
      findUnique: () =>
        Promise.resolve({
          id: "class-1",
          courseId: "course-1",
          videoId: "video-1",
          video: { videoType: "DRIVE" },
        }),
    },
    enrolledUsers: { count: () => Promise.resolve(enrolled ? 1 : 0) },
    featureFlag: {
      findMany: () => Promise.resolve(world.released === false ? [] : flags),
    },
  });
  const api = createCaller({
    db: db as unknown as TRPCContext["db"],
    session: (signedIn
      ? { user, session: {} }
      : null) as unknown as SessionContext,
    token: null,
    source: "test",
    headers: new Headers(),
    authMethod: "session",
  }) as unknown as Record<
    string,
    Record<string, (input: unknown) => Promise<unknown>>
  >;

  return async (path: string) => {
    const [router = "", name = ""] = path.split(".");
    try {
      await api[router]?.[name]?.({ courseId: "course-1", classId: "class-1" });
      return "OK";
    } catch (error) {
      return error instanceof TRPCError
        ? `${error.code} ${error.message}`
        : String(error);
    }
  };
}

describe("every engagement procedure", () => {
  it("is covered here", () => {
    expect(procedures.length).toBeGreaterThan(UNGATED.length);
    for (const path of UNGATED) expect(procedures).toContain(path);
  });

  it.each(procedures)("%s needs an account", async (path) => {
    expect(await setup({ signedIn: false })(path)).toMatch(/^UNAUTHORIZED/);
  });

  it.each(gated)("%s is off until switched on", async (path) => {
    for (const released of [false, true]) {
      const call = setup({ role: "ADMIN", released });
      expect(await call(path)).toMatch(/not switched on/);
    }
  });

  it.each(gated)("%s is reachable once on", async (path) => {
    expect(await setup({ role: "ADMIN", on: true })(path)).not.toMatch(REFUSED);
  });

  it.each(gated)("%s is closed to people outside the course", async (path) => {
    expect(await setup({ enrolled: false, on: true })(path)).toMatch(REFUSED);
  });

  it.each(["engagement.adjustPoints", "league.audit"])(
    "%s refuses students and mentors",
    async (path) => {
      for (const role of ["STUDENT", "MENTOR"] as const)
        expect(await setup({ role, on: true })(path)).toMatch(
          /do not have permission/,
        );
    },
  );
});
