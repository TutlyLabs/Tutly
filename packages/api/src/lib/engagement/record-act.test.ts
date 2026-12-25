import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Db } from "@tutly/db";

import type { Act } from "./record-act";
import { recordAct } from "./record-act";

const { handleAct, error } = vi.hoisted(() => ({
  handleAct: vi.fn(),
  error: vi.fn(),
}));
vi.mock("./handle-act", () => ({ handleAct }));
vi.mock("@tutly/logger", () => ({ createLogger: () => ({ error }) }));

const db = {} as Db;
const act: Act = { type: "submission.submitted", submissionId: "s1" };
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

beforeEach(() => {
  vi.resetAllMocks();
});

describe("recordAct", () => {
  it("returns before the handler starts", async () => {
    recordAct(db, act);
    expect(handleAct).not.toHaveBeenCalled();
    await settle();
    expect(handleAct).toHaveBeenCalledExactlyOnceWith(db, {
      ...act,
      at: expect.any(Date) as Date,
    });
  });

  it("keeps the time of the act, not of the handling", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T18:29Z") });
    recordAct(db, act);
    vi.setSystemTime(new Date("2026-12-26T18:31Z"));
    vi.useRealTimers();
    await settle();
    expect(handleAct.mock.calls[0]?.[1]).toMatchObject({
      at: new Date("2026-12-26T18:29Z"),
    });
  });

  it.each([
    [
      "throws",
      () => {
        throw new Error("boom");
      },
    ],
    ["rejects", () => Promise.reject(new Error("boom"))],
  ])("never fails the caller when the handler %s", async (_, handler) => {
    handleAct.mockImplementation(handler);
    expect(() => recordAct(db, act)).not.toThrow();
    await settle();
    expect(error).toHaveBeenCalledOnce();
  });

  it("does not wait for a handler that never finishes", async () => {
    handleAct.mockReturnValue(new Promise(() => undefined));
    const started = Date.now();
    recordAct(db, act);
    expect(Date.now() - started).toBeLessThan(50);
    await settle();
    expect(error).not.toHaveBeenCalled();
  });
});
