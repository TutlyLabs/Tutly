import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const page = vi.hoisted(() => ({ role: "STUDENT", search: "" }));

vi.mock("@/hooks/use-refresh", () => ({ useRefresh: () => vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/assignments",
  useSearchParams: () => new URLSearchParams(page.search),
}));
vi.mock("@/components/auth/ProtectedShell", () => ({
  useAuthSession: () => ({ user: { id: "user-1", role: page.role } }),
}));
vi.mock("@/app/(protected)/courses/class/_components/NewAssignments", () => ({
  default: () => null,
}));

import AssignmentBoard from "./AssignmentBoard";

const mark = { id: "point-1", score: 8, maxScore: null, category: "OTHER" };

function render(submissions: object[], { role = "STUDENT", search = "" } = {}) {
  page.role = role;
  page.search = search;
  return renderToStaticMarkup(
    <AssignmentBoard
      courses={[{ id: "course-1", title: "Databases" }]}
      assignments={[
        {
          id: "course-1",
          classes: [
            {
              attachments: [
                { id: "work-1", title: "Joins worksheet", submissions },
              ],
            },
          ],
        },
      ]}
    />,
  );
}

describe("a student's assignment", () => {
  it.each([
    ["marks and no review", { points: [mark], review: null }],
    [
      "marks while the review is still open",
      { points: [mark], review: { status: "NEEDS_REVIEW" } },
    ],
    ["a finished review", { points: [], review: { status: "REVIEWED" } }],
    ["an automatic score", { points: [], review: { status: "AUTO_SCORED" } }],
  ])("is no longer under review with %s", (_, submission) => {
    expect(render([submission])).not.toContain("Under review");
  });

  it.each([
    ["no marks and no review", { points: [], review: null }],
    [
      "no marks and an open review",
      { points: [], review: { status: "NEEDS_REVIEW" } },
    ],
  ])("stays under review with %s", (_, submission) => {
    expect(render([submission])).toContain("Under review");
  });

  it("shows the result of each attempt", () => {
    const board = render([
      { points: [mark], review: null },
      { points: [{ ...mark, score: 9 }], review: null },
      { points: [], review: { status: "REVIEWED" } },
    ]);
    expect(board).toContain("Evaluated, 8/10");
    expect(board).toContain("Evaluated, 9/10");
    expect(board).toMatch(/Evaluated<\/span>/);
  });

  it("is found by the filter that matches what the badge says", () => {
    const marked = [{ points: [mark], review: null }];
    expect(render(marked, { search: "filter=reviewed" })).toContain(
      "Joins worksheet",
    );
    expect(render(marked, { search: "filter=unreviewed" })).not.toContain(
      "Joins worksheet",
    );
  });
});

describe("the staff view", () => {
  it("counts marked work as evaluated", () => {
    const board = render(
      [
        { points: [{ id: "point-1" }], review: null },
        { points: [], review: { status: "REVIEWED" } },
        { points: [], review: { status: "NEEDS_REVIEW" } },
      ],
      { role: "MENTOR" },
    );
    expect(board).toContain("2 evaluated");
    expect(board).toContain("1 under review");
    expect(board).not.toContain("Evaluated,");
  });
});
