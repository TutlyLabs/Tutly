import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { defineJob, PermanentJobError } from "./define";
import { enqueue, enqueueAndForget, getJobStatus } from "./enqueue";
import { nextRun, startLocalSchedule } from "./local-schedule";
import { jobs } from "./registry";
import { storeInput } from "./run-job";
import { seal, unseal } from "./seal";

vi.mock("@tutly/db", () => ({ db: {} }));

let count = 0;
const uniqueName = () => `test.${++count}`;

beforeEach(() => {
  vi.stubEnv("REDIS_URL", "");
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const makeJob = (
  run: (input: { n: number }) => Promise<unknown>,
  overrides = {},
) =>
  defineJob({
    name: uniqueName(),
    input: z.object({ n: z.number() }),
    run,
    ...overrides,
  });

describe("enqueue without Redis", () => {
  it("does the work in this process", async () => {
    const run = vi.fn(({ n }: { n: number }) => Promise.resolve(n * 2));
    const { local } = await enqueue(makeJob(run), { n: 21 });
    expect(await local).toBe(42);
  });

  it("rejects input that does not match the job", async () => {
    const job = makeJob(() => Promise.resolve());
    await expect(enqueue(job, { n: "1" } as never)).rejects.toThrow();
  });

  it("tries again with growing pauses, then gives up", async () => {
    const run = vi.fn(() => Promise.reject(new Error("down")));
    const job = makeJob(run, { attempts: 3, backoffMs: 1_000 });
    const { local } = await enqueue(job, { n: 1 });
    const outcome = local!.catch((error: Error) => error.message);

    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(run).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1_999);
    expect(run).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledTimes(3);
    expect(await outcome).toBe("down");
  });

  it("does not repeat work that cannot succeed", async () => {
    const run = vi.fn(() => Promise.reject(new PermanentJobError("no")));
    const { local } = await enqueue(makeJob(run), { n: 1 });
    await expect(local).rejects.toThrow("no");
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("runs one job per key", async () => {
    const run = vi.fn(() => Promise.resolve("done"));
    const job = makeJob(run);
    const all = await Promise.all(
      Array.from({ length: 5 }, () => enqueue(job, { n: 1 }, { key: "k" })),
    );
    await Promise.all(all.map((j) => j.local));
    expect(run).toHaveBeenCalledTimes(1);
    expect(new Set(all.map((j) => j.id)).size).toBe(1);
  });

  it("does not let a job that waits to retry hold up others", async () => {
    const failing = makeJob(() => Promise.reject(new Error("x")), {
      backoffMs: 60_000,
    });
    void (await enqueue(failing, { n: 1 })).local!.catch(() => undefined);
    const { local } = await enqueue(
      makeJob(() => Promise.resolve("ok")),
      { n: 1 },
    );
    expect(await local).toBe("ok");
  });

  it("waits for the delay", async () => {
    const run = vi.fn(() => Promise.resolve());
    await enqueue(makeJob(run), { n: 1 }, { delayMs: 5_000 });
    await vi.advanceTimersByTimeAsync(4_999);
    expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("never throws into the action that started it", async () => {
    const job = makeJob(() => Promise.reject(new PermanentJobError("no")));
    await expect(enqueueAndForget(job, { n: 1 })).resolves.toBeUndefined();
    await expect(
      enqueueAndForget(job, { n: "bad" } as never),
    ).resolves.toBeUndefined();
    await vi.advanceTimersByTimeAsync(0);
  });

  it("shows the state of a job to its owner only", async () => {
    const job = makeJob(() => Promise.resolve({ rows: 3 }));
    const { id, local } = await enqueue(job, { n: 1 }, { owner: "alice" });
    await local;
    expect(await getJobStatus(job, id, "alice")).toEqual({
      state: "completed",
      result: { rows: 3 },
    });
    expect(await getJobStatus(job, id, "bob")).toBeNull();
    expect(await getJobStatus(job, "unknown", "alice")).toBeNull();
  });
});

describe("sealed input", () => {
  const secret = "a long enough secret for the test";

  it("survives a round trip and hides the content", () => {
    const sealed = seal({ password: "hunter2" }, secret);
    expect(sealed).not.toContain("hunter2");
    expect(Buffer.from(sealed.slice(10), "base64").toString()).not.toContain(
      "hunter2",
    );
    expect(unseal(sealed, secret)).toEqual({ password: "hunter2" });
  });

  it("is refused after tampering or with another secret", () => {
    const sealed = seal({ a: 1 }, secret);
    const changed = sealed.slice(0, -4) + "AAA=";
    expect(() => unseal(changed, secret)).toThrow();
    expect(() => unseal(sealed, "another secret")).toThrow();
  });

  it("is not stored at all when there is no secret", () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "");
    const job = makeJob(() => Promise.resolve(), { sensitive: true });
    expect(storeInput(job as never, { n: 1 })).toBeNull();
  });
});

describe("repeating jobs without Redis", () => {
  it("reads the pattern in the job's own time zone", () => {
    const monday = { pattern: "5 0 * * 1", timezone: "Asia/Kolkata" };
    expect(nextRun(monday, new Date("2026-12-26T00:00:00Z"))).toEqual(
      new Date("2026-12-27T18:35:00Z"),
    );
  });

  it("starts the job every time it is due", async () => {
    vi.setSystemTime(new Date("2026-12-26T00:00:30Z"));
    const run = vi.fn(() => Promise.resolve());
    const job = defineJob({
      name: uniqueName(),
      input: z.object({}),
      run,
      repeat: { pattern: "*/5 * * * *", timezone: "Asia/Kolkata" },
    });
    const stop = startLocalSchedule([job as never]);
    await vi.advanceTimersByTimeAsync(15 * 60_000);
    expect(run).toHaveBeenCalledTimes(3);
    stop();
    await vi.advanceTimersByTimeAsync(15 * 60_000);
    expect(run).toHaveBeenCalledTimes(3);
  });
});

describe("registry", () => {
  it("has unique names", () => {
    const names = jobs.map((job) => job.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("marks every job that carries secrets", () => {
    const sensitive = jobs.filter((job) => job.sensitive).map((j) => j.name);
    expect(sensitive).toEqual(
      expect.arrayContaining(["email.send", "users.import"]),
    );
  });
});
