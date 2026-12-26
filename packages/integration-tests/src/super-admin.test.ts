import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Organization } from "@tutly/db";
import { db } from "@tutly/db";

import type { TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied, expectError } from "./harness/expect";
import { createOrganization, createUser, uid } from "./harness/factories";
import { as, Browser } from "./harness/session";

const PASSWORD = "integration-password";

let api: Api["superAdmin"];
let college: Organization;
let instructor: TestUser;

beforeAll(async () => {
  api = (await as(await createUser(null, { role: "SUPER_ADMIN" }))).superAdmin;
});
beforeEach(async () => {
  college = await createOrganization();
  instructor = await createUser(college, { role: "INSTRUCTOR" });
});

const roleOf = async ({ id }: { id: string }) =>
  (await db.user.findUniqueOrThrow({ where: { id } })).role;
const adminNames = async () =>
  (await api.getOrganization({ orgId: college.id })).admins.map(
    ({ person }) => person.username,
  );

describe("who runs a college", () => {
  it("is chosen from its staff, and can be an instructor again", async () => {
    const setAdmin = (isAdmin: boolean) =>
      api.setAdmin({ userId: instructor.id, isAdmin });
    await setAdmin(true);
    await setAdmin(true);
    expect(await roleOf(instructor)).toBe("ADMIN");
    expect(await adminNames()).toEqual([instructor.username]);
    const listed = await api.listOrganizations({ search: college.orgCode });
    expect(listed.organizations).toMatchObject([
      { id: college.id, admins: 1, _count: { users: 1 } },
    ]);

    await setAdmin(false);
    expect(await roleOf(instructor)).toBe("INSTRUCTOR");
    expect(await adminNames()).toEqual([]);
  });

  it("is never a student, somebody turned off or somebody without a college", async () => {
    const [student, gone, stranger] = await Promise.all([
      createUser(college),
      createUser(college, { role: "INSTRUCTOR", disabledAt: new Date() }),
      createUser(null, { role: "INSTRUCTOR" }),
    ]);
    for (const { id } of [student, gone])
      await expectError(
        api.setAdmin({ userId: id, isAdmin: true }),
        "BAD_REQUEST",
      );
    for (const userId of [stranger.id, "nobody"])
      await expectError(api.setAdmin({ userId, isAdmin: true }), "NOT_FOUND");
    expect(await roleOf(student)).toBe("STUDENT");
  });

  it("never turns a student into an instructor on the way back", async () => {
    const student = await createUser(college);
    await api.setAdmin({ userId: student.id, isAdmin: false });
    expect(await roleOf(student)).toBe("STUDENT");
  });

  it("offers the staff of this college only", async () => {
    const other = await createOrganization();
    const [mentor] = await Promise.all([
      createUser(college, { role: "MENTOR" }),
      createUser(college),
      createUser(other, { role: "INSTRUCTOR" }),
    ]);
    const staff = async (search?: string) =>
      (await api.listStaff({ orgId: college.id, search })).map(
        ({ person }) => person.id,
      );
    expect(await staff()).toEqual([instructor.id, mentor.id]);
    expect(await staff(mentor.username)).toEqual([mentor.id]);
  });
});

describe("the first admin of a new college", () => {
  const somebody = () => ({
    name: "Grace Fernandes",
    username: `STAFF${uid()}`,
    email: "",
  });

  it("gets a first password and chooses an own one", async () => {
    const person = somebody();
    const { oneTimePassword } = await api.addAdmin({
      orgId: college.id,
      person,
    });
    const user = await db.user.findUniqueOrThrow({
      where: { username: person.username },
      select: { role: true, organizationId: true, oneTimePasswordUntil: true },
    });
    expect(user).toEqual({
      role: "ADMIN",
      organizationId: college.id,
      oneTimePasswordUntil: expect.any(Date) as Date,
    });
    const browser = new Browser();
    expect((await browser.signIn(person.username, oneTimePassword)).ok).toBe(
      true,
    );
  });

  it("is not somebody who is on Tutly already", async () => {
    const add = (username: string) =>
      api.addAdmin({
        orgId: college.id,
        person: { ...somebody(), username },
      });
    await expectError(add(instructor.username), "CONFLICT");
    expect(await roleOf(instructor)).toBe("INSTRUCTOR");
    await expectError(
      api.addAdmin({ orgId: "nowhere", person: somebody() }),
      "NOT_FOUND",
    );
  });
});

describe("a new password for an admin", () => {
  it("ends the old one, and is not for anybody else", async () => {
    const admin = await createUser(college, {
      role: "ADMIN",
      password: PASSWORD,
    });
    const browser = new Browser();
    await browser.signIn(admin.username, PASSWORD);
    const { oneTimePassword } = await api.newAdminPassword({
      userId: admin.id,
    });
    expect(await db.session.count({ where: { userId: admin.id } })).toBe(0);
    const signsIn = async (password: string) =>
      (await new Browser().signIn(admin.username, password)).ok;
    expect(await signsIn(PASSWORD)).toBe(false);
    expect(await signsIn(oneTimePassword)).toBe(true);

    const superAdmin = await createUser(null, { role: "SUPER_ADMIN" });
    for (const { id: userId } of [instructor, superAdmin])
      await expectError(api.newAdminPassword({ userId }), "NOT_FOUND");
  });
});

describe("a college", () => {
  it("keeps its code to itself, however it is typed", async () => {
    const code = `C${uid()}`;
    const add = (orgCode: string) =>
      api.createOrganization({ name: "Lakeside", orgCode });
    expect((await add(` ${code.toLowerCase()} `)).orgCode).toBe(code);
    await expectError(add(code.toLowerCase()), "CONFLICT");
  });

  it("can lose its office again", async () => {
    const orgId = college.id;
    await api.updateOrganization({ orgId, contactEmail: "a@b.example" });
    await api.updateOrganization({ orgId, contactEmail: null });
    expect((await api.getOrganization({ orgId })).contactEmail).toBeNull();
  });
});

it("is all refused to the people of a college", async () => {
  for (const role of ["STUDENT", "MENTOR", "INSTRUCTOR", "ADMIN"] as const) {
    const { superAdmin } = await as(await createUser(college, { role }));
    const userId = instructor.id;
    await expectDenied(superAdmin.setAdmin({ userId, isAdmin: true }));
    await expectDenied(superAdmin.newAdminPassword({ userId }));
    await expectDenied(superAdmin.listStaff({ orgId: college.id }));
    await expectDenied(superAdmin.getOrganization({ orgId: college.id }));
    await expectDenied(
      superAdmin.addAdmin({
        orgId: college.id,
        person: { name: "A", username: "ABC123", email: "" },
      }),
    );
  }
  expect(await roleOf(instructor)).toBe("INSTRUCTOR");
});
