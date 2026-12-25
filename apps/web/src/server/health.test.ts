import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createHealth, findSchemaDrift, schemaCheck } from "@tutly/db/health";

const boom = () => Promise.reject(new Error("down"));
const fine = () => Promise.resolve();

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("createHealth", () => {
  it("is ready only when every check passes, and names the one that failed", async () => {
    const onFailure = vi.fn();
    const health = createHealth({
      checks: { database: fine, schema: boom },
      onFailure,
    });

    expect(await health.ready()).toEqual({
      ok: false,
      status: "unavailable",
      checks: { database: "ok", schema: "failed" },
    });
    expect(onFailure).toHaveBeenCalledWith("schema", expect.any(Error));
  });

  it("does not flood the log while a check stays broken", async () => {
    const onFailure = vi.fn();
    let database = boom;
    const health = createHealth({
      checks: { database: () => database() },
      onFailure,
      cacheMs: 0,
      repeatFailureMs: 30_000,
    });
    for (let i = 0; i < 10; i++) await health.ready();
    expect(onFailure).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(30_000);
    await health.ready();
    expect(onFailure).toHaveBeenCalledTimes(2);

    database = fine as typeof boom;
    await health.ready();
    database = boom;
    await health.ready();
    expect(onFailure).toHaveBeenCalledTimes(3);
  });

  it("fails a check that hangs instead of hanging with it", async () => {
    const health = createHealth({
      checks: { database: () => new Promise(() => undefined) },
      timeoutMs: 500,
    });
    const report = health.ready();
    await vi.advanceTimersByTimeAsync(500);
    expect(await report).toMatchObject({ ok: false });
  });

  it("runs the checks once for a burst of probes, then again after the cache expires", async () => {
    const database = vi.fn(fine);
    const health = createHealth({ checks: { database }, cacheMs: 1_000 });

    await Promise.all(Array.from({ length: 50 }, () => health.ready()));
    expect(database).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1_000);
    await health.ready();
    expect(database).toHaveBeenCalledTimes(2);
  });

  it("keeps startup green through a later outage, so a blip cannot unroute every replica", async () => {
    let database = boom;
    const health = createHealth({
      checks: { database: () => database() },
      cacheMs: 0,
    });
    expect((await health.startup()).ok).toBe(false);

    database = fine as typeof boom;
    expect((await health.startup()).ok).toBe(true);

    database = boom;
    expect((await health.startup()).ok).toBe(true);
    expect((await health.ready()).ok).toBe(false);
  });

  it("reports draining on both probes without running checks", async () => {
    let draining = false;
    const database = vi.fn(fine);
    const health = createHealth({
      checks: { database },
      isDraining: () => draining,
      cacheMs: 0,
    });
    await health.startup();
    draining = true;

    expect(await health.ready()).toMatchObject({
      ok: false,
      status: "draining",
    });
    expect(await health.startup()).toMatchObject({
      ok: false,
      status: "draining",
    });
    expect(database).toHaveBeenCalledTimes(1);
  });
});

function fakeDb(failing: Record<string, string>) {
  return new Proxy(
    {},
    {
      get: (_target, delegate: string) => ({
        findMany: async () => {
          const code = failing[delegate];
          if (code) throw Object.assign(new Error(code), { code });
          return [];
        },
      }),
    },
  );
}

describe("schema check", () => {
  it("reports models with a missing table or column", async () => {
    const drift = await findSchemaDrift(
      fakeDb({ video: "P2022", user: "P2021" }),
    );
    expect(drift.sort()).toEqual(["User", "Video"]);
  });

  it("does not mistake an unreachable database for drift", async () => {
    await expect(findSchemaDrift(fakeDb({ user: "P1001" }))).rejects.toThrow(
      "P1001",
    );
  });

  it("recovers once the schema is pushed, then stops querying", async () => {
    const failing: Record<string, string> = { video: "P2022" };
    const check = schemaCheck(fakeDb(failing), 10_000);
    await expect(check()).rejects.toThrow("behind: Video");

    delete failing.video;
    await expect(check()).rejects.toThrow("behind");
    vi.advanceTimersByTime(10_000);
    await expect(check()).resolves.toBeUndefined();

    failing.video = "P2022";
    await expect(check()).resolves.toBeUndefined();
  });
});
