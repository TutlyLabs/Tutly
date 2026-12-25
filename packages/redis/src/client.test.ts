import { afterEach, describe, expect, it, vi } from "vitest";

import type { RedisClient } from "./client";
import type { FakeRedis } from "./testing/fake-redis";
import { createRedisClient } from "./client";
import { startFakeRedis } from "./testing/fake-redis";

const makeLogger = () => ({ info: vi.fn(), warn: vi.fn() });

let client: RedisClient | undefined;
let server: FakeRedis | undefined;

afterEach(async () => {
  await client?.close();
  await server?.stop();
  client = undefined;
  server = undefined;
});

const readKey = (c: RedisClient) =>
  c.run(
    (redis) => redis.get("k"),
    () => "fallback",
  );

describe("without REDIS_URL", () => {
  it("always uses the fallback and says so once", async () => {
    const logger = makeLogger();
    client = createRedisClient({ url: undefined, logger });

    expect(client.enabled).toBe(false);
    expect(await readKey(client)).toBe("fallback");
    expect(await readKey(client)).toBe("fallback");
    expect(logger.info).toHaveBeenCalledTimes(1);
  });
});

describe("with a working Redis", () => {
  it("returns the value on the very first call", async () => {
    server = await startFakeRedis();
    server.data.set("k", { value: "hello", expiresAt: Infinity });
    client = createRedisClient({ url: server.url, logger: makeLogger() });

    expect(await readKey(client)).toBe("hello");
  });

  it("lets fallback errors reach the caller", async () => {
    client = createRedisClient({ url: undefined, logger: makeLogger() });
    await expect(
      client.run(
        (redis) => redis.get("k"),
        () => Promise.reject(new Error("from the fallback")),
      ),
    ).rejects.toThrow("from the fallback");
  });

  it("does not treat a refused command as an outage", async () => {
    server = await startFakeRedis();
    server.data.set("k", { value: "hello", expiresAt: Infinity });
    const logger = makeLogger();
    client = createRedisClient({ url: server.url, logger, failureLimit: 1 });

    const refused = await client.run<number | string>(
      (redis) => redis.incr("k"),
      () => "fallback",
    );
    expect(refused).toBe("fallback");
    expect(await readKey(client)).toBe("hello");
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });
});

describe("with Redis unavailable", () => {
  it("falls back when nothing is listening and logs once", async () => {
    server = await startFakeRedis();
    const { url } = server;
    await server.stop();
    server = undefined;
    const logger = makeLogger();
    client = createRedisClient({ url, logger });

    for (let i = 0; i < 20; i++) {
      expect(await readKey(client)).toBe("fallback");
    }
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });

  it("bounds the wait when Redis accepts connections but never answers", async () => {
    server = await startFakeRedis();
    server.hang = true;
    client = createRedisClient({
      url: server.url,
      logger: makeLogger(),
      firstConnectWaitMs: 50,
    });

    const answers = await Promise.race([
      Promise.all(Array.from({ length: 50 }, () => readKey(client!))),
      new Promise((resolve) => setTimeout(() => resolve("hung"), 2_000)),
    ]);
    expect(answers).toEqual(Array(50).fill("fallback"));
  });

  it("stops asking a Redis that went silent after connecting", async () => {
    server = await startFakeRedis();
    client = createRedisClient({
      url: server.url,
      logger: makeLogger(),
      commandTimeoutMs: 30,
      failureLimit: 2,
      pauseMs: 60_000,
    });
    await readKey(client);
    server.hang = true;

    await readKey(client);
    await readKey(client);
    const operation = vi.fn(() => Promise.resolve("never"));
    expect(await client.run(operation, () => "fallback")).toBe("fallback");
    expect(operation).not.toHaveBeenCalled();
  });

  it("recovers by itself once Redis is back", async () => {
    server = await startFakeRedis();
    const port = Number(new URL(server.url).port);
    const logger = makeLogger();
    client = createRedisClient({ url: server.url, logger, pauseMs: 10 });
    expect(await readKey(client)).toBeNull();

    await server.stop();
    await vi.waitFor(async () => {
      expect(await readKey(client!)).toBe("fallback");
    });

    server = await startFakeRedis(port);
    server.data.set("k", { value: "back", expiresAt: Infinity });
    await vi.waitFor(
      async () => {
        expect(await readKey(client!)).toBe("back");
      },
      { timeout: 4_000, interval: 100 },
    );
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith("redis available again");
  });
});
