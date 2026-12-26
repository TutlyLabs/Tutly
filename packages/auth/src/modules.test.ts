import { describe, expect, it } from "vitest";

import { MODULE_DEFAULTS, moduleEnabled } from "./modules";

describe("moduleEnabled", () => {
  it("uses the module default when the switch is absent", () => {
    expect(moduleEnabled({ modules: {} }, "assistant")).toBe(
      MODULE_DEFAULTS.assistant,
    );
    expect(moduleEnabled({ modules: {} }, "assistant")).toBe(false);
  });

  it("honours an explicit on or off", () => {
    expect(moduleEnabled({ modules: { assistant: true } }, "assistant")).toBe(
      true,
    );
    expect(
      moduleEnabled({ modules: { assistant: false } }, "assistant"),
    ).toBe(false);
  });

  it("falls back to the default for a missing, null or malformed map", () => {
    expect(moduleEnabled(null, "assistant")).toBe(false);
    expect(moduleEnabled(undefined, "assistant")).toBe(false);
    expect(moduleEnabled({}, "assistant")).toBe(false);
    expect(moduleEnabled({ modules: null }, "assistant")).toBe(false);
    expect(moduleEnabled({ modules: "nonsense" }, "assistant")).toBe(false);
    expect(
      moduleEnabled({ modules: { assistant: "yes" } }, "assistant"),
    ).toBe(false);
  });
});
