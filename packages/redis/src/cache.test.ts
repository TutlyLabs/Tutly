import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Cache, CacheAudience, CacheEntry } from "./cache";
import type { RedisClient } from "./client";
import type { FakeRedis } from "./testing/fake-redis";
import { createCache } from "./cache";
import { createRedisClient } from "./client";
import { startFakeRedis } from "./testing/fake-redis";

const silent = { info: vi.fn(), warn: vi.fn() };

let server: FakeRedis;
let redis: RedisClient;
let cache: Cache;

beforeEach(async () => {
  server = await startFakeRedis();
  redis = createRedisClient({ url: server.url, logger: silent });
  cache = createCache(redis);
});
afterEach(async () => {
  await redis.close();
  await server.stop();
});

const organization = (organizationId: string, role = "STUDENT") =>
  ({ kind: "organization", organizationId, role }) as const;

const entry = (overrides: Partial<CacheEntry> = {}): CacheEntry => ({
  name: "ranking",
  audience: organization("org-1"),
  params: { courseId: "c1" },
  tags: ["course:c1"],
  ttlSeconds: 60,
  ...overrides,
});

const loader = <T>(value: T) => vi.fn(() => Promise.resolve(value));

describe("read", () => {
  it("loads once, then answers from the cache with types intact", async () => {
    const value = {
      at: new Date("2026-01-01"),
      rows: [{ n: 1 }],
      none: undefined,
    };
    const load = loader(value);
    expect(await cache.read(entry(), load)).toEqual(value);
    expect(await cache.read(entry(), load)).toEqual(value);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("uses one Redis round trip for a hit, whatever the number of tags", async () => {
    const tagged = entry({ tags: ["a", "b", "c"] });
    await cache.read(tagged, loader(1));
    server.commands.length = 0;
    await cache.read(tagged, loader(2));
    expect(server.commands.map(([name]) => name)).toEqual(["mget"]);
  });

  it("loads once for a crowd that arrives together", async () => {
    const load = vi.fn(
      () => new Promise((resolve) => setTimeout(() => resolve("v"), 40)),
    );
    const results = await Promise.all(
      Array.from({ length: 200 }, () => cache.read(entry(), load)),
    );
    expect(new Set(results)).toEqual(new Set(["v"]));
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("passes errors on and does not remember them", async () => {
    const failing = () => Promise.reject(new Error("database down"));
    await expect(cache.read(entry(), failing)).rejects.toThrow("database down");
    expect(await cache.read(entry(), loader("fine"))).toBe("fine");
  });

  it("does not store very large values", async () => {
    const load = loader("x".repeat(1024 * 1024 + 1));
    await cache.read(entry(), load);
    await cache.read(entry(), load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("expires", async () => {
    await cache.read(entry({ ttlSeconds: 0.05 }), loader("old"));
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(await cache.read(entry(), loader("new"))).toBe("new");
  });
});

describe("isolation", () => {
  const audiences: CacheAudience[] = [
    { kind: "public" },
    organization("org-1"),
    organization("org-2"),
    organization("org-1", "MENTOR"),
    { kind: "user", organizationId: "org-1", role: "STUDENT", userId: "u1" },
    { kind: "user", organizationId: "org-1", role: "STUDENT", userId: "u2" },
    { kind: "user", organizationId: "org-2", role: "STUDENT", userId: "u1" },
    { kind: "user", organizationId: null, role: "STUDENT", userId: "u1" },
    { kind: "user", organizationId: "org-1", role: "MENTOR", userId: "u1" },
  ];

  it("never gives one audience another's value", async () => {
    for (const [i, audience] of audiences.entries()) {
      await cache.read(entry({ audience }), loader(`secret-${i}`));
    }
    for (const [i, audience] of audiences.entries()) {
      const load = loader("not cached");
      expect(await cache.read(entry({ audience }), load)).toBe(`secret-${i}`);
      expect(load).not.toHaveBeenCalled();
    }
  });

  it("cannot be confused by ids that contain separators", async () => {
    await cache.read(
      entry({ audience: organization("a", 'b","c'), params: {} }),
      loader("first"),
    );
    expect(
      await cache.read(
        entry({ audience: organization('a","b', "c"), params: {} }),
        loader("second"),
      ),
    ).toBe("second");
  });

  it("keeps parameters apart, including missing and null", async () => {
    const values = [{ m: "x" }, { m: null }, {}, { m: "null" }, { n: "x" }];
    for (const [i, params] of values.entries()) {
      expect(await cache.read(entry({ params }), loader(i))).toBe(i);
    }
  });

  it("rejects a stored value that belongs to someone else", async () => {
    await cache.read(entry(), loader("org-1 data"));
    const [stolen] = [...server.data.entries()].filter(([key]) =>
      key.startsWith("tutly:cache:"),
    );
    const other = entry({ audience: organization("org-2") });
    await cache.read(other, loader("org-2 data"));
    for (const key of server.data.keys()) {
      if (key.startsWith("tutly:cache:")) server.data.set(key, stolen![1]);
    }
    expect(await cache.read(other, loader("org-2 data"))).toBe("org-2 data");
  });
});

describe("invalidate", () => {
  it("drops every entry with the tag and no other", async () => {
    const other = entry({ params: { courseId: "c2" }, tags: ["course:c2"] });
    const both = entry({ name: "report", tags: ["course:c1", "course:c2"] });
    await cache.read(entry(), loader("old"));
    await cache.read(other, loader("kept"));
    await cache.read(both, loader("old"));

    await cache.invalidate(["course:c1"]);

    expect(await cache.read(entry(), loader("new"))).toBe("new");
    expect(await cache.read(both, loader("new"))).toBe("new");
    expect(await cache.read(other, loader("new"))).toBe("kept");
  });

  it("wins over a load that started before the change", async () => {
    let finish: (value: string) => void = () => undefined;
    const slow = cache.read(
      entry(),
      () => new Promise<string>((resolve) => (finish = resolve)),
    );
    await vi.waitFor(() =>
      expect(server.commands.some(([name]) => name === "mget")).toBe(true),
    );
    await new Promise((resolve) => setTimeout(resolve, 10));

    await cache.invalidate(["course:c1"]);
    const fresh = cache.read(entry(), loader("after"));
    expect(await fresh).toBe("after");

    finish("before");
    expect(await slow).toBe("before");
    expect(await cache.read(entry(), loader("after"))).toBe("after");
  });
});

describe("without Redis", () => {
  it("loads every time and invalidates nothing", async () => {
    const offline = createCache(
      createRedisClient({ url: undefined, logger: silent }),
    );
    const load = loader("v");
    await offline.read(entry(), load);
    await offline.read(entry(), load);
    await offline.invalidate(["course:c1"]);
    expect(load).toHaveBeenCalledTimes(2);
  });
});
