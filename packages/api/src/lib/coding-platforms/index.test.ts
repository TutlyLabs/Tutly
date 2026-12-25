import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const respond = vi.fn<(url: string) => Response | Promise<Response>>();

const load = async () => {
  vi.resetModules();
  return import("./index");
};

beforeEach(() => {
  respond.mockReset();
  vi.stubGlobal("fetch", (url: string) =>
    Promise.resolve().then(() => respond(url)),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("validatePlatformHandles", () => {
  it("tells a wrong handle from a platform that is down", async () => {
    respond.mockImplementation((url) => {
      if (url.includes("github")) return new Response("{}", { status: 404 });
      if (url.includes("codechef")) return new Response("", { status: 503 });
      if (url.includes("codeforces")) throw new TypeError("fetch failed");
      return new Response('{"status":true}');
    });
    const { validatePlatformHandles } = await load();

    expect(
      await validatePlatformHandles({
        github: "nobody",
        codechef: "someone",
        codeforces: "someone",
        hackerrank: "someone",
      }),
    ).toEqual({
      valid: false,
      invalidFields: ["github"],
      unavailableFields: ["codechef", "codeforces"],
    });
  });

  it("accepts a profile when nothing could be checked", async () => {
    respond.mockImplementation(() => new Response("", { status: 500 }));
    const { validatePlatformHandles } = await load();
    expect(await validatePlatformHandles({ leetcode: "someone" })).toEqual({
      valid: true,
      invalidFields: [],
      unavailableFields: ["leetcode"],
    });
  });

  it("keeps a handle inside its own path segment", async () => {
    respond.mockImplementation(() => new Response("{}"));
    const { validatePlatformHandles } = await load();
    await validatePlatformHandles({ github: "../orgs/a?b=c" });
    expect(respond).toHaveBeenCalledWith(
      "https://api.github.com/users/..%2Forgs%2Fa%3Fb%3Dc",
    );
  });
});

describe("getPlatformScores", () => {
  it("still returns the other scores when one platform is down", async () => {
    respond.mockImplementation((url) =>
      url.includes("github")
        ? new Response('{"public_repos":3,"followers":2}')
        : new Response("", { status: 503 }),
    );
    const { getPlatformScores } = await load();
    const scores = await getPlatformScores({
      github: "someone",
      codechef: "someone",
    });
    expect(scores.totalScore).toBe(40);
    expect(scores.codechef).toBeNull();
  });
});
