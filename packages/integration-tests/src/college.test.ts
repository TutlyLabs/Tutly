import { describe, expect, it } from "vitest";

import { createCaller, createTRPCContext } from "@tutly/api";
import { db } from "@tutly/db";

import { expectDenied, expectError } from "./harness/expect";
import { createOrganization, createUser, uid } from "./harness/factories";
import { anonymous, as } from "./harness/session";

const visit = async (host: string) =>
  createCaller(
    await createTRPCContext({ headers: new Headers({ host }), session: null }),
  ).college.atThisAddress();

async function college(status: "ACTIVE" | "PENDING_VERIFICATION" = "ACTIVE") {
  const organization = await createOrganization();
  const domain = `${uid().toLowerCase()}.example.test`;
  await db.organizationDomain.create({
    data: {
      organizationId: organization.id,
      domain,
      domainType: "CUSTOM",
      status,
    },
  });
  return { organization, domain };
}

describe("the college at an address", () => {
  it("is known before anybody signs in, by its name, logo and office", async () => {
    const { organization, domain } = await college();
    expect(await visit(`${domain.toUpperCase()}:443`)).toEqual({
      name: organization.name,
      logo: organization.logo,
      contactEmail: organization.contactEmail,
      hasGoogle: true,
      hasGitHub: true,
    });
  });

  it("is not known at another address or before it is confirmed", async () => {
    const { domain } = await college("PENDING_VERIFICATION");
    expect(await visit(domain)).toBeNull();
    expect(await visit("learn.example.test")).toBeNull();
  });

  it("is not known once it has been suspended", async () => {
    const { organization, domain } = await college();
    await db.organization.update({
      where: { id: organization.id },
      data: { status: "SUSPENDED" },
    });
    expect(await visit(domain)).toBeNull();
  });
});

describe("the settings of a college", () => {
  const details = {
    name: "Lakeside College",
    contactEmail: "a@b.example",
    certificateSigner: "Dr. Meera Rao, Principal",
  };

  it("are for whoever runs it, and nobody else", async () => {
    const { organization } = await college();
    for (const role of ["STUDENT", "MENTOR", "INSTRUCTOR"] as const) {
      const { college: settings } = await as(
        await createUser(organization, { role }),
      );
      await expectDenied(settings.settings());
      await expectDenied(settings.update(details));
      await expectDenied(settings.setModule({ name: "files", isOn: false }));
    }
    await expectDenied((await anonymous()).college.settings());
  });

  it("change this college only", async () => {
    const [mine, other] = await Promise.all([college(), college()]);
    const admin = await as(
      await createUser(mine.organization, { role: "ADMIN" }),
    );
    await admin.college.update(details);
    await admin.college.setModule({ name: "files", isOn: false });

    expect(await admin.college.settings()).toMatchObject({
      ...details,
      addresses: [mine.domain],
      modules: { files: false, code: true, assistant: false },
    });
    expect(
      await db.organization.findUnique({
        where: { id: other.organization.id },
      }),
    ).toMatchObject({ name: other.organization.name, modules: {} });
  });

  it("keep the other switches when one is pressed", async () => {
    const admin = await as(
      await createUser(await createOrganization(), { role: "ADMIN" }),
    );
    for (const name of ["files", "code"] as const)
      await admin.college.setModule({ name, isOn: false });
    expect((await admin.college.settings()).modules).toMatchObject({
      files: false,
      code: false,
    });
  });

  it("take a logo only from a picture this person has uploaded", async () => {
    const { organization } = await college();
    const [me, colleague] = await Promise.all([
      createUser(organization, { role: "ADMIN" }),
      createUser(organization, { role: "ADMIN" }),
    ]);
    const upload = (uploadedById: string) =>
      db.file.create({
        data: {
          name: "logo.png",
          internalName: `${uid()}.png`,
          fileType: "AVATAR",
          isPublic: true,
          isUploaded: true,
          publicUrl: `https://media.example.test/${uid()}.png`,
          uploadedById,
        },
      });
    const [own, theirs] = await Promise.all([
      upload(me.id),
      upload(colleague.id),
    ]);
    const admin = await as(me);

    await expectError(
      admin.college.update({ ...details, logoFileId: theirs.id }),
      "NOT_FOUND",
    );
    await admin.college.update({ ...details, logoFileId: own.id });
    await admin.college.update(details);
    expect((await admin.college.settings()).logo).toBe(own.publicUrl);
    await admin.college.update({ ...details, logoFileId: null });
    expect((await admin.college.settings()).logo).toBeNull();
  });
});

describe("a college that keeps profiles inside", () => {
  it("closes them for visitors, not for the college, and opens them again", async () => {
    const { organization } = await college();
    const [student, classmate, runs] = await Promise.all([
      createUser(organization, { isProfilePublic: true }),
      createUser(organization),
      createUser(organization, { role: "ADMIN" }),
    ]);
    const handle = `asha-${uid().toLowerCase()}`;
    await db.profile.create({
      data: { userId: student.id, handle, audience: "ANYONE" },
    });
    const admin = await as(runs);
    const isShown = async (viewer: Awaited<ReturnType<typeof as>>) =>
      !(
        "isPrivate" in
        (await viewer.users.getPublicProfile({ username: handle }))
      );

    expect(await isShown(await anonymous())).toBe(true);
    await admin.college.setModule({ name: "public_profiles", isOn: false });
    expect(await isShown(await anonymous())).toBe(false);
    expect(await isShown(await as(classmate))).toBe(true);
    expect(await (await as(student)).profile.settings()).toMatchObject({
      audience: "COLLEGE",
      staysInCollege: true,
    });
    await expectError(
      (await as(student)).profile.setAudience({
        audience: "ANYONE",
        isAdult: true,
      }),
      "BAD_REQUEST",
    );

    await admin.college.setModule({ name: "public_profiles", isOn: true });
    expect(await isShown(await anonymous())).toBe(true);
  });
});
