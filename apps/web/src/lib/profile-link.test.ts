import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const native = vi.hoisted(() => ({
  isNative: vi.fn(),
  shareUrl: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/native", () => ({ isNative: native.isNative }));
vi.mock("@/lib/native-files", () => ({ shareUrl: native.shareUrl }));

import { copyLink, profileUrl } from "./profile-link";

const writeText = vi.fn();
const LINK = "https://learn.example.com/u/ada-l";

beforeEach(() => {
  vi.clearAllMocks();
  writeText.mockResolvedValue(undefined);
  vi.stubGlobal("window", { location: { origin: "https://localhost" } });
  vi.stubGlobal("navigator", { clipboard: { writeText } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("profileUrl", () => {
  it("leads to the website from the installed app", () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://learn.example.com/");
    expect(profileUrl("ada-l")).toBe(LINK);
  });

  it("stays on the same site in a browser", () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "");
    expect(profileUrl("ada-l")).toBe("https://localhost/u/ada-l");
  });
});

describe("copyLink", () => {
  it("copies the link", async () => {
    await expect(copyLink(LINK)).resolves.toBe("copied");
    expect(writeText).toHaveBeenCalledExactlyOnceWith(LINK);
    expect(native.shareUrl).not.toHaveBeenCalled();
  });

  it("offers to share it when the app may not copy", async () => {
    vi.stubGlobal("navigator", {});
    native.isNative.mockReturnValue(true);
    await expect(copyLink(LINK)).resolves.toBe("shared");
    expect(native.shareUrl).toHaveBeenCalledExactlyOnceWith({ url: LINK });
  });

  it("fails in a browser that refuses", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    native.isNative.mockReturnValue(false);
    await expect(copyLink(LINK)).rejects.toThrow("denied");
  });
});
