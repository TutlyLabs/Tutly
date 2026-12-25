import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Db } from "@tutly/db";

import type { JobContext } from "./define";
import { runBackfill } from "../lib/engagement/backfill";
import { countPastPoints } from "./count-past-points";
import { enqueueAndForget } from "./enqueue";

vi.mock("@tutly/db", () => ({ db: {} }));
vi.mock("./enqueue", () => ({ enqueueAndForget: vi.fn() }));
vi.mock("../lib/engagement/backfill", () => ({ runBackfill: vi.fn() }));

const context: JobContext = {
  db: {} as Db,
  jobId: "job",
  attempt: 1,
  reportProgress: () => Promise.resolve(),
};
const input = {
  startedAt: "2026-12-26T00:00:00.000Z",
  scope: { courseId: null, organizationId: "org" },
  after: null,
};

describe("counting past points", () => {
  beforeEach(() => vi.clearAllMocks());

  it("queues the next step where this one stopped", async () => {
    const after = { courseId: "c1", position: "1:a9" };
    vi.mocked(runBackfill).mockResolvedValue(after);
    await countPastPoints.run(input, context);
    await countPastPoints.run(input, context);
    const [first, second] = vi.mocked(enqueueAndForget).mock.calls;
    expect(first?.[1]).toEqual({ ...input, after });
    // A step that ran twice still leads to one next step.
    expect(first?.[2]?.key).toBe(second?.[2]?.key);
  });

  it("ends when everything is counted", async () => {
    vi.mocked(runBackfill).mockResolvedValue(null);
    await countPastPoints.run(input, context);
    expect(enqueueAndForget).not.toHaveBeenCalled();
  });
});
