import { describe, expect, it, vi } from "vitest";

import { isLoadError, loadWithRetry } from "./load-with-retry";

const failure = Object.assign(new Error("Loading chunk 42 failed."), {
  name: "ChunkLoadError",
});

describe("loadWithRetry", () => {
  it("downloads once when it works", async () => {
    const load = vi.fn().mockResolvedValue("editor");
    await expect(loadWithRetry(load)).resolves.toBe("editor");
    expect(load).toHaveBeenCalledOnce();
  });

  it("tries again after a dropped request", async () => {
    const load = vi
      .fn()
      .mockRejectedValueOnce(failure)
      .mockResolvedValue("editor");
    await expect(loadWithRetry(load, 2, 0)).resolves.toBe("editor");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("gives up after the last try", async () => {
    const load = vi.fn().mockRejectedValue(failure);
    await expect(loadWithRetry(load, 2, 0)).rejects.toBe(failure);
    expect(load).toHaveBeenCalledTimes(3);
  });
});

describe("isLoadError", () => {
  it("tells a failed download from a bug", () => {
    expect(isLoadError(failure)).toBe(true);
    expect(isLoadError(new Error("Loading CSS chunk 7 failed."))).toBe(true);
    expect(isLoadError(new TypeError("x is undefined"))).toBe(false);
  });
});
