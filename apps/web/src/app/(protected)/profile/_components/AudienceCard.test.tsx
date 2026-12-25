import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ settings: {} as object }));

vi.mock("@/trpc/react", () => ({
  api: {
    useUtils: () => ({}),
    profile: {
      settings: { useQuery: () => ({ data: server.settings }) },
      suggestHandles: { useQuery: () => ({ data: ["ada-l", "ada-dev"] }) },
      checkHandle: { useQuery: () => ({}) },
      setHandle: { useMutation: () => ({}) },
      setAudience: { useMutation: () => ({}) },
      setHiddenSections: { useMutation: () => ({}) },
    },
  },
}));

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

describe("AudienceCard", () => {
  it("shows who can see the page, and the link to share", () => {
    const html = render();
    expect(controls(html, /role="radio".*aria-checked="true"/)).toEqual([
      "COLLEGE",
    ]);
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
});
