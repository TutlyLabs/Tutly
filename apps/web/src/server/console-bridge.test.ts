import { describe, expect, it, vi } from "vitest";

import type { Logger } from "@tutly/logger";

import { installConsoleBridge } from "./console-bridge";

function setup() {
  const log = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };
  const target = {} as Console;
  installConsoleBridge(log as unknown as Logger, target);
  return { log, target };
}

describe("console bridge", () => {
  it("maps methods to levels and strips colour codes", () => {
    const { log, target } = setup();
    target.log("\u001b[32m ✓ Ready\u001b[39m in %dms", 12);
    target.warn("careful");
    expect(log.info).toHaveBeenCalledWith({}, "✓ Ready in 12ms");
    expect(log.warn).toHaveBeenCalledWith({}, "careful");
  });

  it("passes errors and objects as fields, so redaction sees their keys", () => {
    const { log, target } = setup();
    const err = new Error("boom");
    target.error("failed:", err, { password: "x" });
    expect(log.error).toHaveBeenCalledWith(
      { err, details: [{ password: "x" }] },
      "failed:",
    );
  });

  it("ignores blank lines", () => {
    const { log, target } = setup();
    target.log("");
    expect(log.info).not.toHaveBeenCalled();
  });
});
