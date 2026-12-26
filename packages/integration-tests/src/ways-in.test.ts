import { beforeEach, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { TestUser } from "./harness/factories";
import { createOrganization, createUser } from "./harness/factories";
import { fakeService } from "./harness/services";
import { as, Browser } from "./harness/session";

let person: TestUser;
let admin: TestUser;

beforeEach(async () => {
  const organization = await createOrganization();
  [person, admin] = await Promise.all([
    createUser(organization),
    createUser(organization, { role: "ADMIN" }),
  ]);
});

/** Goes to the other service, says yes there and comes back. */
async function comeFromGitHub() {
  const accountId = String(Math.floor(Math.random() * 1e9));
  await db.account.create({
    data: { userId: person.id, providerId: "github", accountId },
  });
  fakeService("https://github.com", () =>
    Response.json({ access_token: "token", token_type: "bearer" }),
  );
  fakeService("https://api.github.com", (request) =>
    Response.json(
      request.url.endsWith("/emails")
        ? [{ email: person.email, primary: true, verified: true }]
        : { id: accountId, login: "asha", name: "Asha", email: person.email },
    ),
  );
  const browser = new Browser();
  const started = await browser.auth("/sign-in/social", {
    provider: "github",
    callbackURL: "/auth/post-login",
    errorCallbackURL: "/sign-in",
  });
  const { url } = (await started.json()) as { url: string };
  const state = new URL(url).searchParams.get("state");
  const back = await browser.auth(`/callback/github?code=yes&state=${state}`);
  return {
    leadsTo: back.headers.get("location"),
    sessions: await db.session.count({ where: { userId: person.id } }),
  };
}

it("lets people in from another service", async () => {
  expect(await comeFromGitHub()).toEqual({
    leadsTo: "/auth/post-login",
    sessions: 1,
  });
});

it("does not, once the college has switched it off", async () => {
  const { college } = await as(admin);
  await college.setModule({ name: "github_sign_in", isOn: false });
  const { leadsTo, sessions } = await comeFromGitHub();
  expect(sessions).toBe(0);
  expect(leadsTo).toContain("/sign-in?error=WAY_IN_IS_OFF");
});

it("leaves the other services as they were", async () => {
  const { college } = await as(admin);
  await college.setModule({ name: "google_sign_in", isOn: false });
  expect((await comeFromGitHub()).sessions).toBe(1);
});
