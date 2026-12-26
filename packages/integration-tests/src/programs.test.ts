import { createHash, randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import * as authRoute from "@/app/api/auth/[...all]/route";
import * as mcpRoute from "@/app/mcp/route";
import { beforeAll, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { TestUser } from "./harness/factories";
import { createOrganization, createUser, uid } from "./harness/factories";
import { as, Browser } from "./harness/session";

const PASSWORD = "correct-horse-battery";
const ORIGIN = "http://localhost:3000";
const REDIRECT = "https://study-helper.example.test/callback";
const RESOURCE = `${ORIGIN}/mcp`;
const SCOPE = "openid profile email offline_access";

let person: TestUser;
let browser: Browser;

beforeAll(async () => {
  const organization = await createOrganization();
  person = await createUser(organization, {
    role: "INSTRUCTOR",
    password: PASSWORD,
  });
  browser = new Browser();
  await browser.signIn(person.username, PASSWORD);
});

const createProgram = () =>
  db.oauthClient.create({
    data: {
      id: randomUUID(),
      clientId: `client-${uid()}`,
      name: "Study Helper",
      redirectUris: [REDIRECT],
      scopes: SCOPE.split(" "),
      grantTypes: ["authorization_code", "refresh_token"],
      responseTypes: ["code"],
      tokenEndpointAuthMethod: "none",
      createdAt: new Date(),
      updatedAt: new Date(),
      oauthclientresources: {
        create: { id: randomUUID(), resourceId: RESOURCE },
      },
    },
  });

const askForToken = async (fields: Record<string, string>) => {
  const response = await authRoute.POST(
    new NextRequest(`${ORIGIN}/api/auth/oauth2/token`, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "x-real-ip": "203.0.113.9",
      },
      body: new URLSearchParams(fields).toString(),
    }),
  );
  return {
    status: response.status,
    body: (await response.json()) as {
      access_token: string;
      refresh_token: string;
    },
  };
};

/** What another program does until it may act for somebody. */
async function connect(clientId: string) {
  const verifier = randomUUID() + randomUUID();
  const query = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: REDIRECT,
    scope: SCOPE,
    state: "state",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    resource: RESOURCE,
  });
  const asked = await browser.auth(`/oauth2/authorize?${query.toString()}`);
  const page = new URL(asked.headers.get("location")!, ORIGIN);
  expect(`${page.pathname}: ${page.searchParams.get("error")}`).toBe(
    "/oauth/consent: null",
  );

  const allowed = await browser.auth("/oauth2/consent", {
    accept: true,
    oauth_query: page.searchParams.toString(),
  });
  const { url } = (await allowed.json()) as { url: string };
  const { body } = await askForToken({
    grant_type: "authorization_code",
    client_id: clientId,
    code: new URL(url).searchParams.get("code")!,
    redirect_uri: REDIRECT,
    code_verifier: verifier,
    resource: RESOURCE,
  });
  return body;
}

const listTools = async (token: string) => {
  const response = await mcpRoute.POST(
    new NextRequest(`${ORIGIN}/mcp`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    }),
  );
  return response.status;
};

describe("a program that uses Tutly for somebody", () => {
  it("works until it is removed, and then at once no more", async () => {
    const { clientId } = await createProgram();
    const other = await createProgram();
    const token = await connect(clientId);
    const otherToken = await connect(other.clientId);
    expect(await listTools(token.access_token)).toBe(200);

    const api = await as(person);
    expect(await api.oauth.programs()).toHaveLength(2);
    await api.oauth.removeProgram({ clientId });

    expect(await api.oauth.programs()).toMatchObject([
      { clientId: other.clientId, name: "Study Helper" },
    ]);
    expect(await listTools(token.access_token)).toBe(401);
    const again = await askForToken({
      grant_type: "refresh_token",
      client_id: clientId,
      refresh_token: token.refresh_token,
    });
    expect(again.status).toBe(400);
    expect(await listTools(otherToken.access_token)).toBe(200);
  });

  it("cannot be removed for somebody else", async () => {
    const { clientId } = await createProgram();
    const { access_token } = await connect(clientId);
    const organization = await createOrganization();
    const stranger = await as(await createUser(organization));
    expect(await stranger.oauth.programs()).toEqual([]);
    await stranger.oauth.removeProgram({ clientId });
    expect(await listTools(access_token)).toBe(200);
  });
});

describe("staff viewing as somebody", () => {
  it("see the programs and devices, and end none of them", async () => {
    const { organizationId } = await db.user.findUniqueOrThrow({
      where: { id: person.id },
    });
    const student = await createUser({ id: organizationId! });
    const viewing = new Browser();
    await viewing.signIn(person.username, PASSWORD);
    await viewing.auth("/admin/impersonate-user", { userId: student.id });
    const { oauth, users } = viewing.api;

    expect(await oauth.programs.query()).toEqual([]);
    const { currentSessionId } = await users.getUserSessions.query();
    for (const call of [
      () => oauth.removeProgram.mutate({ clientId: "any" }),
      () => users.deleteOtherSessions.mutate(),
      () => users.deleteSession.mutate({ sessionId: currentSessionId! }),
    ])
      await expect(call()).rejects.toThrow("Only the person themselves");
  });
});

describe("other devices", () => {
  const isIn = async (device: Browser) =>
    device.api.users.getUserProfile.query().then(
      () => true,
      () => false,
    );

  it("are signed out together, and by a new password, but not this one", async () => {
    const user = await createUser(await createOrganization(), {
      password: PASSWORD,
    });
    const [here, phone] = [new Browser(), new Browser()];
    for (const device of [here, phone])
      await device.signIn(user.username, PASSWORD);

    await here.api.users.deleteOtherSessions.mutate();
    expect([await isIn(here), await isIn(phone)]).toEqual([true, false]);

    await phone.signIn(user.username, PASSWORD);
    await here.api.users.changePassword.mutate({
      oldPassword: PASSWORD,
      password: "seven green kites",
      confirmPassword: "seven green kites",
    });
    expect([await isIn(here), await isIn(phone)]).toEqual([true, false]);
  });
});
