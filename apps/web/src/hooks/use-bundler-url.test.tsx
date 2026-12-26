// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

it.each([
  ["", false, "/sandpack"],
  ["", true, "/sandpack?closed=1"],
  ["7", true, "/sandpack?v=7&closed=1"],
])(
  "gives version %j and closed %s the right address",
  async (version, isClosed, end) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubEnv("NEXT_PUBLIC_SANDPACK_BUNDLER_URL", "/sandpack");
    vi.stubEnv("NEXT_PUBLIC_SANDPACK_VERSION", version);
    const { useBundlerUrl } = await import("./use-bundler-url");
    const Address = () => useBundlerUrl({ isClosed });
    const place = document.createElement("div");
    const root = createRoot(place);
    await act(async () => root.render(<Address />));
    expect(place.textContent).toBe(`${window.location.origin}${end}`);
    await act(async () => root.unmount());
  },
);
