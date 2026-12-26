import { beforeAll, describe, expect, it, vi } from "vitest";

import type { Organization } from "@tutly/db";
import { db } from "@tutly/db";

import { expectDenied, expectError } from "./harness/expect";
import { outbox } from "./harness/email";
import { createOrganization, createUser, uid } from "./harness/factories";
import { as, Browser } from "./harness/session";

let organization: Organization;
let staff: Awaited<ReturnType<typeof createUser>>;

beforeAll(async () => {
  organization = await createOrganization();
  staff = await createUser(organization, {
    role: "INSTRUCTOR",
    password: "staff-pass-123",
  });
});

const issue = async (userIds: string[]) =>
  (await as(staff)).users.issueOneTimePasswords({ userIds });

describe("temporary passwords", () => {
  it("signs a new student in once, then they set their own password", async () => {
    const student = await createUser(organization, { role: "STUDENT" });
    const { issued } = await issue([student.id]);
    expect(issued).toHaveLength(1);
    const password = issued[0]!.oneTimePassword;
    expect(password).toMatch(/^[a-z0-9]{5}-[a-z0-9]{5}$/);

    // The one-time password opens the door.
    expect(
      (await new Browser().signIn(student.username, password)).status,
    ).toBe(200);

    // ...but the session may do nothing but set a new password.
    const capped = await as(student);
    await expectError(capped.users.getUserProfile(), "FORBIDDEN");
    await capped.users.setInitialPassword({ newPassword: "my-own-password-1" });

    // Now it is a normal account with its own password.
    const user = await db.user.findUniqueOrThrow({
      where: { id: student.id },
      omit: { oneTimePasswordUntil: false },
    });
    expect(user.oneTimePasswordUntil).toBeNull();
    const back = new Browser();
    expect(
      (await back.signIn(student.username, "my-own-password-1")).status,
    ).toBe(200);
    expect((await (await as(student)).users.getUserProfile())?.id).toBe(
      student.id,
    );
  });

  it("refuses an expired one and points to the college", async () => {
    const student = await createUser(organization, { role: "STUDENT" });
    await issue([student.id]);
    await db.user.update({
      where: { id: student.id },
      data: { oneTimePasswordUntil: new Date(Date.now() - 1000) },
    });

    const expired = await as(student);
    await expectDenied(expired.users.getUserProfile());
    await expectError(
      expired.users.setInitialPassword({ newPassword: "too-late-now-1" }),
      "FORBIDDEN",
    );
  });

  it("caps a temporary session to setting a password", async () => {
    const student = await createUser(organization, { role: "STUDENT" });
    await issue([student.id]);
    const api = await as(student);
    await expectError(api.users.getUserProfile(), "FORBIDDEN");
    // The one allowed call goes through.
    await api.users.setInitialPassword({ newPassword: "a-fresh-password-9" });
  });

  it("ends when staff set a password for the person", async () => {
    const viaReset = await createUser(organization, { role: "STUDENT" });
    const viaImport = await createUser(organization, { role: "STUDENT" });
    await issue([viaReset.id, viaImport.id]);
    await db.user.updateMany({
      where: { id: { in: [viaReset.id, viaImport.id] } },
      data: { oneTimePasswordUntil: new Date(Date.now() - 1000) },
    });

    const api = await as(staff);
    await api.users.instructor_resetPassword({
      email: viaReset.email!,
      newPassword: "set-by-staff-1",
    });
    await api.users.bulkUpsert([
      {
        name: viaImport.name,
        username: viaImport.username,
        email: viaImport.email!,
        password: "set-by-staff-1",
        role: "STUDENT",
      },
    ]);

    for (const student of [viaReset, viaImport]) {
      const browser = new Browser();
      const { status } = await browser.signIn(
        student.username,
        "set-by-staff-1",
      );
      expect(status).toBe(200);
      const profile = await browser.api.users.getUserProfile.query();
      expect(profile?.id).toBe(student.id);
    }
  });

  it("ends when the person resets it by email", async () => {
    const student = await createUser(organization, { role: "STUDENT" });
    await issue([student.id]);
    const browser = new Browser();
    await browser.auth("/request-password-reset", {
      email: student.email,
      redirectTo: "/reset-password",
    });
    const email = await vi.waitFor(() => {
      const found = outbox.find(({ to }) => to.includes(student.email!));
      expect(found).toBeDefined();
      return found;
    });
    const token = /\/reset-password\/([^"?\s]+)/.exec(email?.body ?? "")?.[1];
    const newPassword = "reset-by-email-1";
    const { ok } = await browser.auth("/reset-password", {
      token,
      newPassword,
    });
    expect(ok).toBe(true);

    await browser.signIn(student.username, newPassword);
    const profile = await browser.api.users.getUserProfile.query();
    expect(profile?.id).toBe(student.id);
  });

  it("is only replaced by the person, not by staff viewing as them", async () => {
    const waiting = await createUser(organization, { role: "STUDENT" });
    const social = await createUser(organization, { role: "STUDENT" });
    const { issued } = await issue([waiting.id]);

    const viewAs = async (userId: string) => {
      const browser = new Browser();
      await browser.signIn(staff.username, "staff-pass-123");
      const { status } = await browser.auth("/admin/impersonate-user", {
        userId,
      });
      expect(status).toBe(200);
      return browser.api.users;
    };
    const newPassword = "chosen-by-staff-1";
    const message = "Only the person themselves can choose this password";

    await expect(
      (await viewAs(waiting.id)).setInitialPassword.mutate({ newPassword }),
    ).rejects.toThrow(message);
    await expect(
      (await viewAs(social.id)).changePassword.mutate({
        password: newPassword,
        confirmPassword: newPassword,
      }),
    ).rejects.toThrow(message);

    const { status } = await new Browser().signIn(
      waiting.username,
      issued[0]!.oneTimePassword,
    );
    expect(status).toBe(200);
  });

  it("gives everyone in a list their own, and never touches the ineligible", async () => {
    const a = await createUser(organization, { role: "STUDENT" });
    const b = await createUser(organization, { role: "STUDENT" });
    const owns = await createUser(organization, {
      role: "STUDENT",
      password: "already-mine-1",
    });

    const { issued, skipped } = await issue([a.id, b.id, owns.id]);
    expect(issued.map((person) => person.username).sort()).toEqual(
      [a.username, b.username].sort(),
    );
    // Two distinct passwords, each signs its owner in.
    expect(new Set(issued.map((person) => person.oneTimePassword)).size).toBe(
      2,
    );
    for (const person of issued) {
      expect(
        (await new Browser().signIn(person.username, person.oneTimePassword))
          .status,
      ).toBe(200);
    }
    // The own-password account is reported, and still signs in with its own.
    expect(skipped).toEqual([
      { name: owns.name, username: owns.username, reason: "own-password" },
    ]);
    expect(
      (await new Browser().signIn(owns.username, "already-mine-1")).status,
    ).toBe(200);
  });

  it("bulk import: a password column signs in, an empty one cannot until issued", async () => {
    const withId = uid();
    const withoutId = uid();
    await (
      await as(staff)
    ).users.bulkUpsert([
      {
        name: "With Password",
        username: `with_${withId}`,
        email: `${withId.toLowerCase()}@example.test`,
        password: "set-at-import-1",
        role: "STUDENT",
      },
      {
        name: "Without Password",
        username: `without_${withoutId}`,
        email: `${withoutId.toLowerCase()}@example.test`,
        role: "STUDENT",
      },
    ]);

    expect(
      (await new Browser().signIn(`with_${withId}`, "set-at-import-1")).status,
    ).toBe(200);

    // No password column means no credential: nothing to sign in with yet.
    const without = await db.user.findFirstOrThrow({
      where: { email: `${withoutId.toLowerCase()}@example.test` },
    });
    const credential = await db.account.findFirst({
      where: { userId: without.id, providerId: "credential" },
    });
    expect(credential).toBeNull();
  });
});
