import { beforeEach, describe, expect, it } from "vitest";

import { ADMIN_PLUGIN_ROLES, DISABLED_ADMIN_PATHS } from "./admin-policy";
import { enrichSession } from "./enrich-session";
import { ROLE_NAMES } from "./permissions";
import { createServerAuth } from "./server";
import { createMemoryDb } from "./testing/memory-db";

const BASE_URL = "http://localhost:3000";

const user = (id: string, role: string, organizationId: string | null) => ({
  id,
  name: id,
  username: id.toUpperCase(),
  email: `${id}@example.com`,
  role,
  organizationId,
});

function setup() {
  const { db, rows } = createMemoryDb({
    user: [
      user("student-a", "STUDENT", "org-a"),
      user("mentor-a", "MENTOR", "org-a"),
      user("instructor-a", "INSTRUCTOR", "org-a"),
      user("instructor-none", "INSTRUCTOR", null),
      user("root", "SUPER_ADMIN", null),
      user("student-a2", "STUDENT", "org-a"),
      user("student-b", "STUDENT", "org-b"),
      user("student-none", "STUDENT", null),
    ],
  });
  const auth = createServerAuth({
    secret: "test-secret-test-secret-test-secret",
    baseURL: BASE_URL,
    db,
    useSecureCookies: false,
    password: {
      hash: (plaintext) => Promise.resolve(plaintext),
      verify: ({ password, hash }) => Promise.resolve(password === hash),
    },
    sendResetPassword: () => Promise.resolve(),
    customSessionHandler: ({ user: u, session }) =>
      enrichSession({ db, user: u, session }),
  });
  for (const row of rows.user!) {
    rows.session!.push({
      id: `session-${String(row.id)}`,
      token: `token-${String(row.id)}`,
      userId: row.id,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      createdAt: new Date(),
      updatedAt: new Date(),
      ipAddress: null,
      userAgent: null,
    });
  }
  const post = (as: string, path: string, body: unknown) =>
    auth.handler(
      new Request(`${BASE_URL}/api/auth${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: BASE_URL,
          authorization: `Bearer token-${as}`,
        },
        body: JSON.stringify(body),
      }),
    );
  return { auth, post, rows };
}

describe("admin routes", () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => {
    ctx = setup();
  });

  it.each(DISABLED_ADMIN_PATHS)("%s is not served", async (path) => {
    for (const as of ["student-a", "instructor-a", "root"]) {
      const res = await ctx.post(as, path, { userId: "student-a2" });
      expect(res.status, as).toBe(404);
    }
  });

  it("covers every admin route except impersonation", () => {
    const served = Object.values(ctx.auth.api)
      .map((endpoint) => (endpoint as { path?: string }).path)
      .filter((path): path is string => Boolean(path?.startsWith("/admin/")))
      .filter((path) => !DISABLED_ADMIN_PATHS.includes(path));

    expect(served.sort()).toEqual([
      "/admin/impersonate-user",
      "/admin/stop-impersonating",
    ]);
  });

  it("grants only impersonation, to staff", () => {
    for (const role of ROLE_NAMES) {
      const { statements } = ADMIN_PLUGIN_ROLES[role];
      const staff = role !== "STUDENT" && role !== "MENTOR";
      expect(statements, role).toEqual(staff ? { user: ["impersonate"] } : {});
    }
  });
});

describe("impersonation", () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => {
    ctx = setup();
  });

  const impersonate = (as: string, userId: string) =>
    ctx.post(as, "/admin/impersonate-user", { userId });

  const impersonated = () =>
    ctx.rows.session!.filter((session) => session.impersonatedBy);

  it("lets staff act as a student in their organization", async () => {
    const res = await impersonate("instructor-a", "student-a2");
    expect(res.status).toBe(200);
    expect(impersonated()).toMatchObject([
      { userId: "student-a2", impersonatedBy: "instructor-a" },
    ]);
  });

  it("lets a super admin act as a student in any organization", async () => {
    expect((await impersonate("root", "student-b")).status).toBe(200);
  });

  it.each([
    ["instructor-a", "student-b", 404],
    ["instructor-none", "student-none", 404],
    ["instructor-a", "missing", 404],
    ["instructor-a", "root", 403],
    ["student-a", "student-a2", 403],
    ["mentor-a", "student-a2", 403],
  ])("rejects %s acting as %s", async (as, target, status) => {
    expect((await impersonate(as, target)).status).toBe(status);
    expect(impersonated()).toEqual([]);
  });
});
