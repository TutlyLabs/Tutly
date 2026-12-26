import { describe, expect, it, vi } from "vitest";

import type { Page, Work } from "./types";
import { drawResume } from "./resume";
import { resumeWaitsFor } from "./ResumeLink";

vi.mock("server-only", () => ({}));

const work = (title: string) =>
  ({
    id: "abc",
    title,
    sentence: "What it is and who it is for, in one long sentence. ".repeat(4),
    skills: ["React", "TypeScript"],
    reviewedAt: new Date("2026-12-18"),
    testsPassed: true,
  }) as unknown as Work;

const page = {
  name: "Ananya Rao",
  handle: "ananya-rao",
  isOpen: true,
  role: "STUDENT",
  place: "Hyderabad",
  college: "A College",
  enrolledUsers: [],
  work: [work("A corner shop")],
  certificates: [],
  proof: null,
  profile: null,
} as unknown as Page;

async function draw(changes: Partial<Page> = {}) {
  const file = Buffer.from(await drawResume({ ...page, ...changes }));
  const text = file.toString("latin1");
  return {
    pages: text.match(/\/Type \/Page\b/g)?.length,
    links: [...text.matchAll(/\/URI \(([^)]*)\)/g)].map(([, url]) => url),
  };
}

describe("the resume", () => {
  it("is one page, however much there is", async () => {
    const much = await draw({
      name: "Venkata Satyanarayana Lakshmi Narasimha Raghavendra Subrahmanyam",
      work: Array.from({ length: 6 }, () => work("A long title ".repeat(12))),
      profile: {
        skills: Array.from({ length: 80 }, (_, at) => `Skill ${at}`),
        experiences: Array.from({ length: 9 }, () => ({
          role: "Intern",
          description: "Many words about the work. ".repeat(20),
        })),
      } as never,
    });
    expect(much.pages).toBe(1);
  });

  it("leads to the page only when anyone can open it", async () => {
    const open = await draw();
    expect(open.links.filter((url) => url?.includes("/u/"))).not.toEqual([]);
    expect((await draw({ isOpen: false })).links).toEqual([]);
  });

  it("is offered once there is something for it", () => {
    expect(resumeWaitsFor(page)).toBeNull();
    expect(resumeWaitsFor({ ...page, work: [] })).toContain("Add some work");
    expect(resumeWaitsFor({ ...page, name: "आशा शर्मा" })).toContain(
      "English letters",
    );
  });
});
