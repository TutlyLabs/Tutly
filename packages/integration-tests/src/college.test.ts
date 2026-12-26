import { describe, expect, it } from "vitest";

import { createCaller, createTRPCContext } from "@tutly/api";
import { db } from "@tutly/db";

import { createOrganization, uid } from "./harness/factories";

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
