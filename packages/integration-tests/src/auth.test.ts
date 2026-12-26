import { beforeAll, describe, expect, it, vi } from "vitest";

import type { Organization } from "@tutly/db";
import { db } from "@tutly/db";

import type { TestUser } from "./harness/factories";
import { outbox } from "./harness/email";
import { expectError } from "./harness/expect";
import { createOrganization, createUser, uid } from "./harness/factories";
import { as, Browser } from "./harness/session";

const PASSWORD = "correct-horse-battery";
const NEW_PASSWORD = "a-brand-new-password";

let organization: Organization;
let user: TestUser;
let browser: Browser;

beforeAll(async () => {
  organization = await createOrganization();
});

async function freshUser() {
  user = await createUser(organization, { password: PASSWORD });
  browser = new Browser();
}

const canSignIn = async (identifier: string, password: string) =>
  (await new Browser().signIn(identifier, password)).ok;

describe("sign-in", () => {
  beforeAll(freshUser);

  it.each([
    ["username", () => user.username],
    ["username in another case", () => user.username.toLowerCase()],
    ["email", () => user.email!],
  ])("accepts an existing account by %s", async (_label, identifier) => {
    const visitor = new Browser();
    expect((await visitor.signIn(identifier(), PASSWORD)).status).toBe(200);

    const profile = await visitor.api.users.getUserProfile.query();
    expect(profile?.id).toBe(user.id);
  });

  // Sign-in lower-cases the address, so one stored in mixed case never matches.
  it.fails(
    "accepts an email address that was entered in mixed case",
    async () => {
      const mixed = await createUser(organization, {
        email: `Asha.${uid()}@Example.test`,
        password: PASSWORD,
      });
      expect(await canSignIn(mixed.email!, PASSWORD)).toBe(true);
    },
  );

  it("loads the role and organisation into the session", async () => {
    await browser.signIn(user.username, PASSWORD);
    const { currentUser } =
      await browser.api.dashboard.getStudentDashboardData.query();
    expect(currentUser).toMatchObject({
      id: user.id,
      role: "STUDENT",
      organizationId: organization.id,
    });
  });

  it("rejects a wrong password without creating a session", async () => {
    const before = await db.session.count({ where: { userId: user.id } });
    const visitor = new Browser();
    expect((await visitor.signIn(user.username, "not-the-password")).ok).toBe(
      false,
    );
    expect(await db.session.count({ where: { userId: user.id } })).toBe(before);
    await expect(visitor.api.users.getUserProfile.query()).rejects.toThrow();
  });

  it("rejects an unknown account", async () => {
    expect(await canSignIn("NOBODY_HERE", PASSWORD)).toBe(false);
  });
});

describe("sign-out", () => {
  beforeAll(freshUser);

  it("ends the session", async () => {
    await browser.signIn(user.username, PASSWORD);
    expect(await db.session.count({ where: { userId: user.id } })).toBe(1);

    expect((await browser.auth("/sign-out", {})).ok).toBe(true);

    expect(await db.session.count({ where: { userId: user.id } })).toBe(0);
    await expect(browser.api.users.getUserProfile.query()).rejects.toThrow();
  });
});

describe("disabled account", () => {
  beforeAll(freshUser);

  it("loses its sessions, cannot come back, and can be re-enabled", async () => {
    const instructor = await createUser(organization, { role: "INSTRUCTOR" });
    await browser.signIn(user.username, PASSWORD);

    await (await as(instructor)).users.disableUser({ id: user.id });
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: user.id } })).disabledAt,
    ).not.toBeNull();
    await expect(browser.api.users.getUserProfile.query()).rejects.toThrow();

    const returning = new Browser();
    await returning.signIn(user.username, PASSWORD);
    await expect(returning.api.users.getUserProfile.query()).rejects.toThrow();
    expect(await db.session.count({ where: { userId: user.id } })).toBe(0);

    await (await as(instructor)).users.disableUser({ id: user.id });
    const restored = new Browser();
    await restored.signIn(user.username, PASSWORD);
    expect((await restored.api.users.getUserProfile.query())?.id).toBe(user.id);
  });
});

describe("another service", () => {
  beforeAll(freshUser);

  it("can be removed, and the other ones and the password stay", async () => {
    // Both services may know this person by the same number.
    await db.account.createMany({
      data: ["google", "github"].map((providerId) => ({
        userId: user.id,
        providerId,
        accountId: "12345",
      })),
    });
    await browser.signIn(user.username, PASSWORD);
    const connected = async () =>
      (await browser.api.users.getUserSessions.query()).accounts;
    const github = (await connected()).find(
      ({ providerId }) => providerId === "github",
    );

    const answer = await browser.auth("/unlink-account", {
      accountId: github?.id,
    });
    expect(answer.ok).toBe(true);
    expect(
      (await connected()).map(({ providerId }) => providerId).sort(),
    ).toEqual(["credential", "google"]);
    expect(await canSignIn(user.username, PASSWORD)).toBe(true);
  });
});

describe("password change", () => {
  beforeAll(freshUser);

  it("needs the current password", async () => {
    const api = await as(user);
    const change = { password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD };
    await expect(api.users.changePassword(change)).rejects.toThrow();
    await expect(
      api.users.changePassword({ ...change, oldPassword: "not-the-password" }),
    ).rejects.toThrow();
    expect(await canSignIn(user.username, PASSWORD)).toBe(true);
  });

  it("needs a matching confirmation", async () => {
    await expectError(
      (await as(user)).users.changePassword({
        oldPassword: PASSWORD,
        password: NEW_PASSWORD,
        confirmPassword: `${NEW_PASSWORD}-typo`,
      }),
      "BAD_REQUEST",
    );
  });

  it("replaces the password", async () => {
    await (
      await as(user)
    ).users.changePassword({
      oldPassword: PASSWORD,
      password: NEW_PASSWORD,
      confirmPassword: NEW_PASSWORD,
    });
    expect(await canSignIn(user.username, PASSWORD)).toBe(false);
    expect(await canSignIn(user.username, NEW_PASSWORD)).toBe(true);
  });

  it("sets a first password for an account that has none", async () => {
    const passwordless = await createUser(organization);
    await (
      await as(passwordless)
    ).users.changePassword({
      password: NEW_PASSWORD,
      confirmPassword: NEW_PASSWORD,
    });
    expect(await canSignIn(passwordless.username, NEW_PASSWORD)).toBe(true);
  });
});

describe("password reset", () => {
  beforeAll(freshUser);

  it("works once, through the emailed link", async () => {
    const response = await browser.auth("/request-password-reset", {
      email: user.email,
      redirectTo: "/reset-password",
    });
    expect(response.ok).toBe(true);

    const email = await vi.waitFor(() => {
      const found = outbox.find(({ to }) => to.includes(user.email!));
      expect(found).toBeDefined();
      return found;
    });
    const token = /\/reset-password\/([^"?\s]+)/.exec(email?.body ?? "")?.[1];
    expect(token).toBeTruthy();

    const reset = { token, newPassword: NEW_PASSWORD };
    expect((await browser.auth("/reset-password", reset)).ok).toBe(true);
    expect(await canSignIn(user.username, PASSWORD)).toBe(false);
    expect(await canSignIn(user.username, NEW_PASSWORD)).toBe(true);

    expect((await browser.auth("/reset-password", reset)).ok).toBe(false);
  });

  it("takes a roll number, and answers the same for one nobody has", async () => {
    const student = await createUser(organization);
    const ask = (email: string) =>
      browser.auth("/request-password-reset", {
        email,
        redirectTo: "/reset-password",
      });
    const known = await ask(student.username.toLowerCase());
    const mails = () =>
      outbox.filter(({ to }) => to.includes(student.email!)).length;
    await vi.waitFor(() => expect(mails()).toBe(1));

    const sent = outbox.length;
    const unknown = await ask("no such number");
    expect(unknown.status).toBe(known.status);
    expect(await unknown.json()).toEqual(await known.json());
    expect(outbox).toHaveLength(sent);
  });

  it("sends nothing for an unknown address", async () => {
    const before = outbox.length;
    await browser.auth("/request-password-reset", {
      email: "nobody@example.test",
      redirectTo: "/reset-password",
    });
    expect(outbox).toHaveLength(before);
  });

  it("can be done by an instructor of the same organisation", async () => {
    const instructor = await createUser(organization, { role: "INSTRUCTOR" });
    const student = await createUser(organization, { password: PASSWORD });
    await (
      await as(instructor)
    ).users.instructor_resetPassword({
      email: student.email!,
      newPassword: NEW_PASSWORD,
    });
    expect(await canSignIn(student.username, PASSWORD)).toBe(false);
    expect(await canSignIn(student.username, NEW_PASSWORD)).toBe(true);
  });
});
