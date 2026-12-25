import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({
  settings: {} as object,
  audience: {} as object,
  audienceOptions: {} as object,
  setSettings: vi.fn(),
  invalidate: vi.fn(),
}));
const { isNative, toast } = vi.hoisted(() => ({
  isNative: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("sonner", () => ({ toast }));
vi.mock("@/lib/native", () => ({ isNative }));
vi.mock("@/trpc/react", () => ({
  api: {
    useUtils: () => ({
      profile: {
        invalidate: server.invalidate,
        settings: { setData: server.setSettings },
      },
      users: { getPublicProfile: { invalidate: server.invalidate } },
    }),
    profile: {
      settings: { useQuery: () => ({ data: server.settings }) },
      suggestHandles: { useQuery: () => ({ data: ["ada-l", "ada-dev"] }) },
      checkHandle: { useQuery: () => ({}) },
      setHandle: { useMutation: () => ({}) },
      setAudience: {
        useMutation: (options: object) => {
          server.audienceOptions = options;
          return server.audience;
        },
      },
      setHiddenSections: { useMutation: () => ({}) },
    },
  },
}));

import { createQueryClient } from "@/trpc/query-client";

import { AudienceCard } from "./AudienceCard";

const render = (changes: object = {}) => {
  server.settings = {
    handle: "ada-l",
    audience: "COLLEGE",
    hiddenSections: [],
    under18: false,
    ...changes,
  };
  return renderToStaticMarkup(<AudienceCard />);
};

const controls = (html: string, pattern: RegExp) =>
  [...html.matchAll(/<button[^>]*role="(?:radio|switch)"[^>]*>/g)]
    .map(([tag]) => tag)
    .filter((tag) => pattern.test(tag))
    .map((tag) => /id="[^"]*-([A-Za-z_]+)"/.exec(tag)?.[1]);

const CHECKED = /aria-checked="true"/;
const DISABLED = / disabled=""/;
const CHOSEN = /role="radio".*aria-checked="true"/;

beforeEach(() => {
  vi.clearAllMocks();
  isNative.mockReturnValue(false);
  server.audience = {};
});
afterEach(() => vi.unstubAllGlobals());

describe("AudienceCard", () => {
  it("shows who can see the page, and the link to share", () => {
    const html = render();
    expect(controls(html, CHOSEN)).toEqual(["COLLEGE"]);
    expect(controls(html, DISABLED)).toEqual([]);
    expect(html).toContain("/u/</span>ada-l");
    expect(html).toContain("Copy link");
  });

  it("asks for a link first, with ideas from the name", () => {
    const html = render({ handle: null });
    expect(html).toContain("Choose your link");
    expect(html).toContain(">ada-dev</button>");
    expect(html).toContain("You can change it 5 times");
    expect(html).not.toContain("Copy link");
  });

  it("switches hidden parts off", () => {
    const html = render({ hiddenSections: ["about", "college"] });
    expect(
      controls(html, /role="switch"/).filter(
        (name) => !controls(html, CHECKED).includes(name),
      ),
    ).toEqual(["about", "college"]);
  });

  it("keeps the page of somebody under 18 inside the college", () => {
    const html = render({ under18: true });
    expect(controls(html, DISABLED)).toEqual(["ANYONE", "links", "activity"]);
    expect(html).toContain("from the age of 18");
    expect(html).toContain("hidden until you are 18");
  });

  it("goes back to the saved choice and says so when a change fails", async () => {
    server.audience = { isPending: true, variables: { audience: "ONLY_ME" } };
    expect(controls(render(), CHOSEN)).toEqual(["ONLY_ME"]);

    vi.stubGlobal("window", { location: { origin: "https://x.test" } });
    const client = createQueryClient();
    await expect(
      client
        .getMutationCache()
        .build(client, {
          ...server.audienceOptions,
          mutationFn: () => Promise.reject(new Error("Failed to fetch")),
        })
        .execute(undefined),
    ).rejects.toThrow();
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      "Something went wrong. Please try again.",
      expect.anything(),
    );
    expect(toast.success).not.toHaveBeenCalled();
    expect(server.setSettings).not.toHaveBeenCalled();
    expect(server.invalidate).toHaveBeenCalled();

    server.audience = { isPending: false, variables: { audience: "ONLY_ME" } };
    expect(controls(render(), CHOSEN)).toEqual(["COLLEGE"]);
  });

  it("opens the page from the installed app only when anyone can see it", () => {
    isNative.mockReturnValue(true);
    expect(render()).not.toContain("Open page");
    expect(render({ audience: "ANYONE" })).toContain("Open page");
  });
});
