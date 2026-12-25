import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const load = (target: string) => {
  vi.stubEnv("NEXT_PUBLIC_BUILD_TARGET", target);
  return import("./profile-path");
};

const open = vi.fn();
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubGlobal("window", { open, location: { origin: "https://localhost" } });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("on the website", () => {
  it("opens the public page in a new tab", async () => {
    const { profilePath, profileTarget, useOpenProfile } = await load("");
    expect(profilePath("S26_001")).toBe("/u/S26_001");
    expect(profileTarget).toBe("_blank");
    useOpenProfile()("S26_001");
    expect(open).toHaveBeenCalledExactlyOnceWith("/u/S26_001", "_blank");
    expect(push).not.toHaveBeenCalled();
  });

  it("shares the address on screen", async () => {
    const { shownProfileUrl } = await load("");
    const href = "https://learn.example.com/u/ada-l";
    vi.stubGlobal("window", { location: { href } });
    expect(shownProfileUrl()).toBe(href);
  });
});

describe("in the phone app", () => {
  it("shows a profile inside the app", async () => {
    const { profilePath, profileTarget, useOpenProfile } =
      await load("capacitor");
    expect(profilePath("a+b&c")).toBe("/profile/view?u=a%2Bb%26c");
    expect(profileTarget).toBeUndefined();
    useOpenProfile()("S26_001");
    expect(push).toHaveBeenCalledExactlyOnceWith("/profile/view?u=S26_001");
    expect(open).not.toHaveBeenCalled();
  });

  it("shares the address of the website", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://learn.example.com");
    const { shownProfileUrl } = await load("capacitor");
    vi.stubGlobal("window", { location: { search: "?u=ada-l" } });
    expect(shownProfileUrl()).toBe("https://learn.example.com/u/ada-l");
  });

  it("opens a shared profile link, and leaves other links as they are", async () => {
    const { pathInApp } = await load("capacitor");
    const go = (path: string) =>
      pathInApp(new URL(path, "https://learn.example.com"));
    expect(go("/u/ada-l")).toBe("/profile/view?u=ada-l");
    expect(go("/u/a%26b/")).toBe("/profile/view?u=a%26b");
    expect(go("/courses/class?id=1&classId=2#notes")).toBe(
      "/courses/class?id=1&classId=2#notes",
    );
  });
});
