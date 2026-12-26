import { describe, expect, it } from "vitest";

import { keepsRight, MODULE_DEFAULTS, moduleEnabled } from "./modules";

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
    expect(moduleEnabled({ modules: { assistant: false } }, "assistant")).toBe(
      false,
    );
  });

  it("falls back to the default for a missing, null or malformed map", () => {
    expect(moduleEnabled(null, "assistant")).toBe(false);
    expect(moduleEnabled(undefined, "assistant")).toBe(false);
    expect(moduleEnabled({}, "assistant")).toBe(false);
    expect(moduleEnabled({ modules: null }, "assistant")).toBe(false);
    expect(moduleEnabled({ modules: "nonsense" }, "assistant")).toBe(false);
    expect(moduleEnabled({ modules: { assistant: "yes" } }, "assistant")).toBe(
      false,
    );
  });
});

describe("keepsRight", () => {
  const organization = { modules: { instructors_make_courses: false } };
  const may = (role: string) =>
    keepsRight({ role, organization }, "instructors_make_courses");

  it("takes a right from instructors, never from the admin", () => {
    expect(may("INSTRUCTOR")).toBe(false);
    expect(may("ADMIN")).toBe(true);
    expect(may("SUPER_ADMIN")).toBe(true);
  });

  it("leaves every right until a college takes it away", () => {
    expect(
      keepsRight(
        { role: "INSTRUCTOR", organization },
        "instructors_add_people",
      ),
    ).toBe(true);
    expect(keepsRight({ role: "INSTRUCTOR" }, "instructors_make_courses")).toBe(
      true,
    );
  });
});
