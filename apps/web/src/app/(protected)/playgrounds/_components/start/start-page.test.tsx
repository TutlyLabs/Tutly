// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { takeAhead } from "@/lib/drafts/ahead";

import type { SavedDraft } from "./DraftRows";
import StartPage from "./StartPage";

const server = vi.hoisted(() => ({
  hasDrafts: true,
  hasAll: true,
  drafts: [] as unknown[],
  courses: [] as string[],
}));

vi.mock("@/trpc/react", () => {
  const query = (data: unknown) => ({
    useQuery: () => ({ data, isPending: false, isError: false }),
  });
  return {
    api: {
      useUtils: () => ({
        client: { drafts: { get: { query: () => new Promise(() => null) } } },
      }),
      drafts: { list: { useQuery: () => query(server.drafts).useQuery() } },
      courses: {
        getAllCourses: {
          useQuery: () =>
            query(server.courses.map((title) => ({ title }))).useQuery(),
        },
      },
      featureFlags: {
        isEnabled: { useQuery: () => query(server.hasAll).useQuery() },
      },
      features: {
        mine: {
          useQuery: () =>
            query([
              {
                courseId: "c1",
                features: server.hasDrafts
                  ? ["engagement.playgroundDrafts"]
                  : [],
              },
            ]).useQuery(),
        },
      },
    },
  };
});

const draft = (
  place: SavedDraft["place"],
  rest: Partial<SavedDraft> = {},
): SavedDraft => ({
  key: JSON.stringify(place),
  place,
  title: null,
  assignment: null,
  isShared: false,
  savedAt: new Date("2026-12-25T10:00:00Z"),
  ...rest,
});

describe("the start of the playgrounds", () => {
  let root: Root;
  const open = async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const container = document.createElement("div");
    document.body.replaceChildren(container);
    root = createRoot(container);
    await act(async () => root.render(<StartPage />));
  };
  const links = () =>
    [...document.querySelectorAll("a")].map((link) => ({
      words: link.textContent,
      href: link.getAttribute("href"),
      element: link,
    }));
  const rows = () =>
    [...document.querySelectorAll("[data-slot=row]")].map(
      (row) => row.textContent,
    );

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-26T10:00:00Z") });
    Object.assign(server, { hasDrafts: true, hasAll: true, drafts: [] });
    server.courses = [];
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("shows the last three drafts, and all of them when asked", async () => {
    const assignment = {
      id: "a1",
      title: "Landing page",
      courseId: "c1",
      course: "Web basics",
      submissionMode: "SANDBOX",
    };
    server.drafts = [
      draft({ assignmentId: "a1" }, { assignment }),
      // Its assignment is gone, so there is nothing to open.
      draft({ assignmentId: "a2" }),
      draft({ template: "vue", name: "k1" }, { title: "Weather" }),
      draft({ template: "react" }),
      draft({ template: "html-css-js", name: "k2" }),
    ];
    await open();
    expect(rows()).toHaveLength(3);
    expect(rows()[0]).toContain("Landing page");
    expect(rows()[1]).toContain("Weather");
    expect(rows()[1]).toContain("Vue");
    expect(links().slice(0, 3)).toMatchObject([
      { href: "/playgrounds/sandbox?assignmentId=a1" },
      { href: "/playgrounds/sandbox?template=vue&name=Vue&draft=k1" },
      { href: "/playgrounds/sandbox?template=react&name=React" },
    ]);
    const more = [...document.querySelectorAll("button")].find(
      (button) => button.textContent === "All 4",
    );
    await act(async () => more!.click());
    expect(links()[3]).toMatchObject({
      href: "/playgrounds/html-css-js?draft=k2",
    });
  });

  it("begins a new one under a new name and without waiting", async () => {
    await open();
    expect(document.body.textContent).not.toContain("Your drafts");
    const page = links().find(({ words }) => words?.startsWith("HTML"))!;
    const name = new URL(page.href!, "http://x").searchParams.get("draft");
    expect(name).toMatch(/^[a-z0-9]{10}$/);
    page.element.addEventListener("click", (event) => event.preventDefault());
    await act(async () => page.element.click());
    await expect(takeAhead(`free:html-css-js~${name}`)).resolves.toEqual({
      isOn: true,
      draft: null,
    });
    expect(takeAhead(`free:html-css-js~${name}`)).toBeNull();
  });

  it("begins with the own courses, and shows a phone only four", async () => {
    server.courses = ["React for beginners", "Business English"];
    await open();
    const names = () => links().map(({ words }) => words);
    expect(names().slice(0, 4)).toEqual([
      "React",
      "HTML, CSS and JavaScript",
      "React with TypeScript",
      "JavaScript with packagesFor libraries from npm",
    ]);
    const hidden = () =>
      document.querySelectorAll("li.max-md\\:hidden a[href*=sandbox]").length;
    expect(hidden()).toBe(6);
    const more = [...document.querySelectorAll("button")].find(
      (button) => button.textContent === "Show all 10",
    );
    await act(async () => more!.click());
    expect(hidden()).toBe(0);
    expect(document.body.textContent).not.toContain("Show all");
  });

  it("keeps to what the college has switched on", async () => {
    Object.assign(server, { hasDrafts: false, hasAll: false });
    await open();
    expect(links().map(({ href }) => href)).toEqual([
      "/playgrounds/html-css-js",
      "/playgrounds/react",
    ]);
  });
});
