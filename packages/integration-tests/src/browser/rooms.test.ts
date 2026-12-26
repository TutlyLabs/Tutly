import http from "node:http";
import type { Browser, Page } from "playwright-core";
import superjson from "superjson";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import {
  createOrganization,
  createUser,
  setPassword,
} from "../harness/factories";
import { APP_URL, launchBrowser, startApp, visit } from "./app";

const PASSWORD = "correct-horse-battery";
const PEOPLE = 8;
/** Pages of each person, to have more of them at once. */
const PAGES = 5;
const ROUNDS = 20;

let app: Awaited<ReturnType<typeof startApp>>;
let browser: Browser;

beforeAll(async () => {
  [app, browser] = await Promise.all([startApp(), launchBrowser()]);
});
afterAll(async () => {
  await browser?.close();
  await app?.stop();
});

/** Tests may not use `fetch`, so that nothing leaves the computer. */
const ask = (
  path: string,
  { body, ...options }: http.RequestOptions & { body?: object } = {},
) =>
  new Promise<http.IncomingMessage>((resolve, reject) => {
    const request = http.request(`${APP_URL}${path}`, options, resolve);
    request.on("error", reject);
    request.end(body && JSON.stringify(body));
  });

async function textOf(answer: http.IncomingMessage) {
  let text = "";
  for await (const part of answer) text += String(part);
  return text;
}

let visitors = 0;

/** Old enough for a room at any hour. */
async function student(organization: { id: string }, name?: string) {
  const user = await createUser(organization, name ? { name } : {});
  await setPassword(user, PASSWORD);
  await db.profile.create({
    data: { userId: user.id, dateOfBirth: new Date("2005-01-10") },
  });
  return user;
}

/** Somebody who is signed in to the running app. */
async function visitor(organization: { id: string }) {
  const user = await student(organization);
  const post = { method: "POST" };
  const signedIn = await ask("/api/auth/sign-in/username", {
    ...post,
    headers: {
      "content-type": "application/json",
      origin: APP_URL,
      // Sign-ins are limited for each address.
      "x-forwarded-for": `203.0.113.${(visitors += 1)}`,
    },
    body: { username: user.username, password: PASSWORD },
  });
  await textOf(signedIn);
  expect(signedIn.statusCode).toBe(200);
  const cookie = (signedIn.headers["set-cookie"] ?? [])
    .map((one) => one.split(";")[0])
    .join("; ");
  const call = async (path: string, input: object) => {
    const answer = await ask(`/api/trpc/${path}`, {
      ...post,
      headers: { cookie, "content-type": "application/json" },
      body: superjson.serialize(input),
    });
    const text = await textOf(answer);
    expect(answer.statusCode, `${path}: ${text}`).toBe(200);
    const { result } = JSON.parse(text) as {
      result: { data: { json: { id: string } } };
    };
    return result.data.json;
  };
  return { call, cookie };
}

type Visitor = Awaited<ReturnType<typeof visitor>>;

/** An open page, and when it heard each piece of news. */
async function open({ cookie }: Visitor, roomId: string) {
  const answer = await ask(`/api/rooms/live?room=${roomId}`, {
    // What a browser asks for, so that nothing collects it to compress it.
    headers: { cookie, "accept-encoding": "gzip, br" },
  });
  expect(answer.statusCode).toBe(200);
  expect(answer.headers["content-encoding"]).toBeUndefined();
  const heard: number[] = [];
  answer.on("data", (part: Buffer) => {
    const count = part.toString().split("event:").length - 1;
    for (let index = 0; index < count; index += 1)
      heard.push(performance.now());
  });
  answer.on("error", () => undefined);
  return { heard, close: () => answer.destroy() };
}

describe("a full room over the real app", () => {
  it("brings news to every open page at once", async () => {
    const organization = await createOrganization();
    const people = await Promise.all(
      Array.from({ length: PEOPLE }, () => visitor(organization)),
    );
    const [host] = people as [Visitor];
    const { id: roomId } = await host.call("rooms.make", {
      name: "Night shift",
      purpose: "",
      startsAt: null,
    });
    const { shareKey } = await db.room.findUniqueOrThrow({
      where: { groupId: roomId },
    });
    for (const one of people.slice(1))
      await one.call("rooms.take", { key: shareKey });

    const pages = await Promise.all(
      people.flatMap((one) =>
        Array.from({ length: PAGES }, () => open(one, roomId)),
      ),
    );
    // Everybody has come in, and the news of that is over.
    await new Promise((resolve) => setTimeout(resolve, 1_000));

    const waits: number[] = [];
    for (let round = 0; round < ROUNDS; round += 1) {
      const before = pages.map(({ heard }) => heard.length);
      const sent = performance.now();
      await host.call("rooms.setSound", {
        roomId,
        sound: round % 2 ? "rain" : "river",
      });
      await expect
        .poll(
          () => pages.every(({ heard }, at) => heard.length > before[at]!),
          {
            timeout: 5_000,
            interval: 5,
          },
        )
        .toBe(true);
      for (const [at, { heard }] of pages.entries())
        waits.push(heard[before[at]!]! - sent);
    }
    waits.sort((a, b) => a - b);
    const part = (share: number) =>
      Math.round(waits[Math.floor(waits.length * share)]!);
    process.stdout.write(
      `rooms: ${pages.length} open pages, ${waits.length} pieces of news, ` +
        `from the press to the page: ${part(0.5)} ms in the middle, ` +
        `${part(0.95)} ms for 95 of 100, ${part(0.999)} ms at most\n`,
    );
    expect(part(0.95)).toBeLessThan(1_000);
    for (const page of pages) page.close();
  }, 120_000);
});

async function enter(page: Page, { username }: { username: string }) {
  await page.getByLabel("Roll number or email").fill(username);
  await page.locator("input[type=password]").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

describe("two friends in a room", () => {
  it("shows each what the other does, without a reload", async () => {
    const organization = await createOrganization();
    const host = await student(organization, "Ananya Rao");
    const friend = await student(organization, "Kabir Khan");

    await visit(browser, "room-host", async (own) => {
      await own.goto("/sign-in?look=new", { waitUntil: "networkidle" });
      await enter(own, host);
      await own.waitForURL("**/dashboard");
      await own.getByRole("link", { name: "Rooms", exact: true }).click();
      await own.getByRole("button", { name: "Make a room" }).click();
      await own.getByLabel("Name").fill("Night shift");
      await own.getByText("Now", { exact: true }).first().click();
      await own.getByRole("button", { name: "Copy the link" }).click();
      await own.waitForURL("**/rooms/room?id=*");
      await own.getByRole("button", { name: "Start now" }).waitFor();
      const { shareKey } = await db.room.findFirstOrThrow({
        where: { group: { members: { some: { userId: host.id } } } },
      });

      await visit(browser, "room-friend", async (other) => {
        await other.goto(`/r/${shareKey}?look=new`, {
          waitUntil: "networkidle",
        });
        const words = await other.locator("body").innerText();
        expect(words).not.toMatch(/Ananya|Night shift/);
        await other.getByRole("button", { name: "Log in" }).click();
        await other.waitForURL("**/sign-in**", { waitUntil: "networkidle" });
        await enter(other, friend);
        await other.waitForURL("**/rooms/shared**");
        await other
          .getByRole("heading", { name: "Ananya keeps a seat for you" })
          .waitFor();
        await other.getByRole("button", { name: "Sit down" }).click();
        await other.waitForURL("**/rooms/room?id=*");
        await own.getByRole("button", { name: "Kabir Khan" }).waitFor();

        await own.getByLabel("Something else").fill("Maths sheet");
        await own.getByRole("button", { name: "Add", exact: true }).click();
        await own.getByRole("button", { name: "Start now" }).click();
        await other.getByText("The chat opens in the break").waitFor();
        await other.getByText("Maths sheet", { exact: true }).waitFor();

        await own.getByRole("button", { name: "Break for all" }).click();
        await other.getByLabel("Write to the room").fill("Chai?");
        await other.keyboard.press("Enter");
        await own.getByText("Chai?", { exact: true }).waitFor();

        await own.getByRole("button", { name: "Kabir Khan" }).click();
        await own.getByRole("menuitem", { name: "Take out" }).click();
        await own.getByRole("button", { name: "Take out" }).click();
        await other
          .getByRole("heading", { name: "You were taken out of Night shift" })
          .waitFor();
        await other.getByRole("button", { name: "Report" }).click();
        await other.getByRole("dialog").getByText("Ananya Rao").waitFor();
      });
    });
  }, 120_000);
});
