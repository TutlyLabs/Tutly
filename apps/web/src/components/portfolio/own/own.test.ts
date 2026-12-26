import { describe, expect, it, vi } from "vitest";

import type { Page } from "../types";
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
