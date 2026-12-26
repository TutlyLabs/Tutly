import { describe, expect, it, vi } from "vitest";

import type { Page } from "../types";
import type { HandIn } from "./WorkDialog";
import { nextSteps } from "./next-steps";

vi.mock("@/trpc/react", () => ({ api: {} }));
vi.mock("@/components/useFileUpload", () => ({}));

const page = (o: object = {}, profile: object | null = null) =>
  ({
    image: null,
    proof: { skills: [] },
    profile,
    ...o,
  }) as unknown as Page;

describe("what could still be added", () => {
  const titles = (of: Page) => nextSteps(of).map(({ title }) => title);

  it("starts with three things for an empty page", () => {
    expect(titles(page())).toEqual([
      "A picture",
      "One line",
      "Your other pages",
    ]);
  });

  it("goes on with the next, and ends", () => {
    const profile = {
      headline: "I build things.",
      socialLinks: { linkedin: "" },
      professionalProfiles: { github: "meera" },
      aboutMe: " ",
      experiences: [],
      skills: [],
    };
    expect(titles(page({ image: "x" }, profile))).toEqual([
      "About you",
      "Experience",
      "Skills",
    ]);
    const full = { ...profile, aboutMe: "Hi", experiences: [{ role: "a" }] };
    const proof = { skills: [{ name: "React" }] };
    expect(titles(page({ image: "x", proof }, full))).toEqual([]);
  });
});

describe("the suggestions for a start", () => {
  const handIn = (submissionId: string, o: object = {}) =>
    ({
      submissionId,
      waitsFor: null,
      testsPassed: false,
      reviewedAt: null,
      isPage: false,
      ...o,
    }) as unknown as HandIn;

  it("put proof first, then what shows itself, then the newest", async () => {
    const { suggest } = await import("./StartView");
    const ids = suggest([
      handIn("newest"),
      handIn("waits", { waitsFor: "DEADLINE", testsPassed: true }),
      handIn("page", { isPage: true }),
      handIn("tested", { testsPassed: true }),
      handIn("both", { testsPassed: true, reviewedAt: new Date() }),
    ]).map(({ submissionId }) => submissionId);
    expect(ids).toEqual(["both", "tested", "page"]);
  });
});
