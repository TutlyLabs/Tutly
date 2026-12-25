import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type { FakeRedis } from "@tutly/redis/testing";
import { startFakeRedis } from "@tutly/redis/testing";

import { getPlatformScores } from ".";

vi.mock("@tutly/db", () => ({ db: {} }));

const HOUR_MS = 60 * 60 * 1_000;
const respond = vi.fn<() => Response>();
let server: FakeRedis;

const withFollowers = (followers: number) => () =>
  new Response(JSON.stringify({ public_repos: 0, followers }));
const total = async () =>
  (await getPlatformScores({ github: "someone" })).totalScore;

beforeAll(async () => {
  server = await startFakeRedis();
  vi.stubEnv("REDIS_URL", server.url);
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await server.stop();
});
beforeEach(() => {
  server.data.clear();
  respond.mockReset();
  vi.stubGlobal("fetch", () => Promise.resolve(respond()));
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.stubEnv("REDIS_URL", server.url);
});

describe("stored scores", () => {
  it("asks the platform once, not on every page view", async () => {
    respond.mockImplementation(withFollowers(2));
    expect(await total()).toBe(10);
    expect(await total()).toBe(10);
    expect(respond).toHaveBeenCalledTimes(1);
  });

  it("answers with the old score at once while a new one is fetched", async () => {
    respond.mockImplementation(withFollowers(2));
    await total();

    vi.setSystemTime(Date.now() + 7 * HOUR_MS);
    respond.mockImplementation(withFollowers(4));
    expect(await total()).toBe(10);
    await vi.waitFor(async () => expect(await total()).toBe(20));
    expect(respond).toHaveBeenCalledTimes(2);
  });

  it("does not ask again for a while after a failure", async () => {
    respond.mockImplementation(() => new Response("", { status: 404 }));
    expect(await total()).toBe(0);
    expect(await total()).toBe(0);
    expect(respond).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 11 * 60_000);
    respond.mockImplementation(withFollowers(2));
    expect(await total()).toBe(10);
  });
});
