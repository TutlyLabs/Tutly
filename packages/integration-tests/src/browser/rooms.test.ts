import superjson from "superjson";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import {
  createOrganization,
  createUser,
  setPassword,
} from "../harness/factories";
import { APP_URL, startApp } from "./app";

const PASSWORD = "correct-horse-battery";
const PEOPLE = 8;
/** Pages of each person, to have more of them at once. */
const PAGES = 5;
const ROUNDS = 20;

let app: Awaited<ReturnType<typeof startApp>>;

beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app?.stop());

/** Somebody who is signed in to the running app. */
async function visitor(organization: { id: string }) {
  const user = await createUser(organization);
  await setPassword(user, PASSWORD);
  await db.profile.create({
    data: { userId: user.id, dateOfBirth: new Date("2005-01-10") },
  });
  const signedIn = await fetch(`${APP_URL}/api/auth/sign-in/username`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: APP_URL },
    body: JSON.stringify({ username: user.username, password: PASSWORD }),
  });
  expect(signedIn.status).toBe(200);
  const cookie = signedIn.headers
    .getSetCookie()
    .map((one) => one.split(";")[0])
    .join("; ");
  const call = async (path: string, input?: object) => {
    const answer = await fetch(`${APP_URL}/api/trpc/${path}`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify(superjson.serialize(input)),
    });
    const { result } = (await answer.json()) as {
      result?: { data: { json: unknown } };
    };
    expect(answer.status, path).toBe(200);
    return result!.data.json as { id: string };
  };
  return { call, cookie };
}

type Visitor = Awaited<ReturnType<typeof visitor>>;

/** An open page, and when it heard each piece of news. */
async function open({ cookie }: Visitor, roomId: string) {
  const stop = new AbortController();
  const answer = await fetch(`${APP_URL}/api/rooms/live?room=${roomId}`, {
    // What a browser asks for, so that nothing collects it to compress it.
    headers: { cookie, "accept-encoding": "gzip, br" },
    signal: stop.signal,
  });
  expect(answer.status).toBe(200);
  const heard: number[] = [];
  const reader = answer.body!.getReader();
  const decoder = new TextDecoder();
  const reading = (async () => {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      const text = decoder.decode(value, { stream: true });
      const count = text.split("event:").length - 1;
      for (let index = 0; index < count; index += 1)
        heard.push(performance.now());
    }
  })().catch(() => undefined);
  return {
    heard,
    close: async () => {
      stop.abort();
      await reading;
    },
  };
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
    await Promise.all(pages.map((page) => page.close()));
  }, 120_000);
});
