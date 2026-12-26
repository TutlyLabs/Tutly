import { NextRequest } from "next/server";
import * as authRoute from "@/app/api/auth/[...all]/route";
import { beforeAll, describe, expect, it } from "vitest";

import { OWN_SESSION_PATHS } from "@tutly/auth/own-session";
import { db } from "@tutly/db";

import type { TestUser } from "./harness/factories";
import { createOrganization, createUser } from "./harness/factories";
import { Browser } from "./harness/session";

const PASSWORD = "correct-horse-battery";

let student: TestUser;
let staff: TestUser;
let theirs: Browser;
let viewing: Browser;

beforeAll(async () => {
  const organization = await createOrganization();
  student = await createUser(organization, { password: PASSWORD });
  staff = await createUser(organization, {
    role: "INSTRUCTOR",
    password: PASSWORD,
  });
  theirs = new Browser();
  await theirs.signIn(student.username, PASSWORD);
  viewing = new Browser();
  await viewing.signIn(staff.username, PASSWORD);
  const { ok } = await viewing.auth("/admin/impersonate-user", {
    userId: student.id,
  });
  expect(ok).toBe(true);
});

const isIn = (browser: Browser) =>
  browser.api.users.getUserProfile.query().then(
    (profile) => profile?.id === student.id,
    () => false,
  );

describe("staff viewing as somebody", () => {
  it.each(OWN_SESSION_PATHS)("look around, but %s is refused", async (path) => {
    // A browser is sent to this one, all others are asked by the page.
    const isPage = path === "/oauth2/authorize";
    const { status } = isPage
      ? await viewing.auth(`${path}?client_id=any&response_type=code`)
      : await viewing.auth(path, { accept: true });
    expect(status).toBe(403);
  });

  it("are recognised by a token as well as by a cookie", async () => {
    const session = await db.session.findFirstOrThrow({
      where: { userId: student.id, impersonatedBy: staff.id },
    });
    const { status } = await authRoute.POST(
      new NextRequest("http://localhost:3000/api/auth/revoke-sessions", {
        method: "POST",
        headers: {
          authorization: `Bearer ${session.token}`,
          "content-type": "application/json",
          "x-real-ip": "203.0.113.7",
        },
        body: "{}",
      }),
    );
    expect(status).toBe(403);
  });

  it("cannot end a session of the person", async () => {
    const { sessions } = await viewing.api.users.getUserSessions.query();
    for (const { id } of sessions)
      await expect(
        viewing.api.users.deleteSession.mutate({ sessionId: id }),
      ).rejects.toThrow("Only the person themselves");
    expect(await isIn(theirs)).toBe(true);
    expect(await isIn(viewing)).toBe(true);
  });

  it("can go back to their own account", async () => {
    const { ok } = await viewing.auth("/admin/stop-impersonating", {});
    expect(ok).toBe(true);
    const profile = await viewing.api.users.getUserProfile.query();
    expect(profile?.id).toBe(staff.id);
  });
});

describe("the person", () => {
  it("still decides, and no list shows what signs a device in", async () => {
    expect((await theirs.auth("/list-sessions")).status).toBe(404);
    const other = new Browser();
    await other.signIn(student.username, PASSWORD);
    const { ok } = await theirs.auth("/revoke-other-sessions", {});
    expect(ok).toBe(true);
    expect([await isIn(theirs), await isIn(other)]).toEqual([true, false]);
  });
});
