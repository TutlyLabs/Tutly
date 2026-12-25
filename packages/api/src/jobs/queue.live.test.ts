import { randomUUID } from "node:crypto";
import { Job } from "bullmq";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { z } from "zod";

import { getRedis } from "@tutly/redis";

import type { JobDefinition } from "./define";
import { WORKER_KEY } from "./connection";
import { defineJob, PermanentJobError } from "./define";
import { closeQueues, enqueue, getJobStatus, getQueue } from "./enqueue";
import { startJobWorker, stopJobWorker } from "./worker";

vi.mock("@tutly/db", () => ({ db: {} }));

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const url = process.env.TEST_REDIS_URL;
const tag = randomUUID().slice(0, 8);
const name = (part: string) => `live.${tag}.${part}`;
const eventually = <T>(check: () => T | Promise<T>) =>
  vi.waitFor(check, { timeout: 10_000, interval: 50 });

describe.skipIf(!url && !process.env.CI)("queue against a live Redis", () => {
  const input = z.object({ value: z.string() });
  const make = (part: string, run: JobDefinition["run"], overrides = {}) =>
    defineJob({
      name: name(part),
      input,
      run: run as never,
      backoffMs: 50,
      ...overrides,
    });
  const start = (...jobs: unknown[]) => startJobWorker(jobs as never);
  const workerIsAnnounced = () =>
    eventually(async () => {
      const found = await getRedis().run(
        (redis) => redis.exists(WORKER_KEY),
        () => 0,
      );
      expect(found).toBe(1);
    });
  const finished = (job: unknown, id: string, owner: string) =>
    eventually(async () => {
      const status = await getJobStatus(job as never, id, owner);
      expect(status?.state).not.toBe("running");
      return status;
    });

  beforeAll(() => {
    vi.stubEnv("REDIS_URL", url);
    vi.stubEnv("BETTER_AUTH_SECRET", "a long enough secret for the test");
  });
  afterEach(async () => {
    await stopJobWorker();
    await getRedis().run(
      (redis) => redis.del(WORKER_KEY),
      () => 0,
    );
  });
  afterAll(async () => {
    for (const lane of ["default", "bulk", "email"] as const) {
      const queue = getQueue(lane)!;
      const jobs = await queue.getJobs();
      await Promise.all(
        jobs
          .filter((job) => job?.name.includes(tag))
          .map((job) => job.remove()),
      );
    }
    await closeQueues();
    await getRedis().close();
    vi.unstubAllEnvs();
  });

  it("does the work here while no worker is running", async () => {
    const job = make("no-worker", () => Promise.resolve("done here"));
    const { local } = await enqueue(job, { value: "x" });
    expect(await local).toBe("done here");
  });

  it("hands work to a worker, once per key, and keeps the result", async () => {
    const run = vi.fn(({ value }: { value: string }) =>
      Promise.resolve(`did ${value}`),
    );
    const job = make("basic", run as never);
    start(job);
    await workerIsAnnounced();

    const sent = await Promise.all(
      Array.from({ length: 5 }, () =>
        enqueue(job, { value: "x" }, { key: tag, owner: "alice" }),
      ),
    );
    expect(sent.every((s) => s.local === undefined)).toBe(true);
    expect(await finished(job, sent[0]!.id, "alice")).toEqual({
      state: "completed",
      result: "did x",
    });
    expect(await getJobStatus(job, sent[0]!.id, "bob")).toBeNull();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("never shows a job as done without its result", async () => {
    let finish = () => {};
    const job = make(
      "ends-meanwhile",
      () => new Promise((resolve) => (finish = () => resolve("result"))),
    );
    start(job);
    await workerIsAnnounced();
    const { id } = await enqueue(job, { value: "x" }, { owner: "alice" });
    const queue = getQueue("default")!;
    const reaches = (state: string) =>
      eventually(async () => expect(await queue.getJobState(id)).toBe(state));
    await reaches("active");

    const load = Job.fromId.bind(Job);
    vi.spyOn(Job, "fromId").mockImplementationOnce(async (...args) => {
      const loaded = await load(...args);
      finish();
      await reaches("completed");
      return loaded;
    });
    expect((await getJobStatus(job, id, "alice"))?.state).toBe("running");
    expect(await getJobStatus(job, id, "alice")).toEqual({
      state: "completed",
      result: "result",
    });
  });

  it("retries, and stops at once when it is pointless", async () => {
    const flaky = vi
      .fn()
      .mockRejectedValueOnce(new Error("first"))
      .mockResolvedValue("second time");
    const hopeless = vi.fn(() => Promise.reject(new PermanentJobError("no")));
    const flakyJob = make("flaky", flaky);
    const hopelessJob = make("hopeless", hopeless);
    start(flakyJob, hopelessJob);
    await workerIsAnnounced();

    const a = await enqueue(flakyJob, { value: "x" }, { owner: "o" });
    const b = await enqueue(hopelessJob, { value: "x" }, { owner: "o" });
    expect(await finished(flakyJob, a.id, "o")).toMatchObject({
      result: "second time",
    });
    expect(await finished(hopelessJob, b.id, "o")).toEqual({ state: "failed" });
    expect(hopeless).toHaveBeenCalledTimes(1);
  });

  it("never stores sensitive input in the clear", async () => {
    let seen = "";
    const job = make(
      "secret",
      (({ value }: { value: string }) => {
        seen = value;
        return Promise.resolve();
      }) as never,
      { sensitive: true },
    );
    start(job);
    await workerIsAnnounced();
    const { id } = await enqueue(job, { value: "hunter2" }, { owner: "o" });
    await finished(job, id, "o");

    const stored = await getQueue("default")!.getJob(id);
    expect(JSON.stringify(stored!.data)).not.toContain("hunter2");
    expect(seen).toBe("hunter2");
  });

  it("finishes the running job before it stops", async () => {
    let started = false;
    let done = false;
    const job = make("slow", async () => {
      started = true;
      await new Promise((resolve) => setTimeout(resolve, 400));
      done = true;
    });
    start(job);
    await workerIsAnnounced();
    await enqueue(job, { value: "x" });
    await eventually(() => expect(started).toBe(true));
    await stopJobWorker();
    expect(done).toBe(true);
  });

  it("schedules repeating jobs and removes ones that are gone", async () => {
    const repeat = { pattern: "0 2 * * *", timezone: "Asia/Kolkata" };
    const job = make("nightly", () => Promise.resolve(), { repeat });
    const scheduled = async () =>
      (await getQueue("default")!.getJobSchedulers()).map((s) => s.key);

    start(job);
    await eventually(async () => {
      expect(await scheduled()).toContain(name("nightly"));
    });
    await stopJobWorker();

    start();
    await eventually(async () => {
      expect(await scheduled()).not.toContain(name("nightly"));
    });
  });
});
