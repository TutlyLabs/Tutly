import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const page = vi.hoisted(() => ({ role: "STUDENT", search: "" }));
const listAssignments = vi.hoisted(() => vi.fn());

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
vi.mock("@/trpc/react", () => ({
  api: { assignments: { listAssignments: { useQuery: listAssignments } } },
}));

import AssignmentBoard from "./AssignmentBoard";

const mark = { score: 8, maxScore: null, category: "OTHER" };

function render(
  work: object,
  { role = "STUDENT", search = "", totalPages = 1 } = {},
) {
  page.role = role;
  page.search = search;
  listAssignments.mockReturnValue({
    isLoading: false,
    data: {
      items: [
        {
          id: "work-1",
          title: "Joins worksheet",
          courseId: "course-1",
          submissionMode: "SANDBOX",
          submissions: 0,
          evaluated: 0,
          attempts: [],
          ...work,
        },
      ],
      total: 1,
      totalPages,
      modes: [],
    },
  });
  return renderToStaticMarkup(
    <AssignmentBoard courses={[{ id: "course-1", title: "Databases" }]} />,
  );
}

beforeEach(() => listAssignments.mockReset());

describe("a student's assignment", () => {
  it("says when nothing was submitted", () => {
    expect(render({ attempts: [] })).toContain("Not submitted");
  });

  it.each([
    ["marks and no review", { points: [mark], review: null }],
    [
      "marks while the review is still open",
      { points: [mark], review: { status: "NEEDS_REVIEW" } },
    ],
    ["a finished review", { points: [], review: { status: "REVIEWED" } }],
    ["an automatic score", { points: [], review: { status: "AUTO_SCORED" } }],
  ])("is no longer under review with %s", (_, attempt) => {
    expect(render({ attempts: [attempt] })).not.toContain("Under review");
  });

  it.each([
    ["no marks and no review", { points: [], review: null }],
    [
      "no marks and an open review",
      { points: [], review: { status: "NEEDS_REVIEW" } },
    ],
  ])("stays under review with %s", (_, attempt) => {
    expect(render({ attempts: [attempt] })).toContain("Under review");
  });

  it("shows the result of each attempt", () => {
    const board = render({
      attempts: [
        { points: [mark], review: null },
        { points: [{ ...mark, score: 9 }], review: null },
        { points: [], review: { status: "REVIEWED" } },
      ],
    });
    expect(board).toContain("Evaluated, 8/10");
    expect(board).toContain("Evaluated, 9/10");
    expect(board).toMatch(/Evaluated<\/span>/);
  });
});

describe("the staff view", () => {
  it("counts evaluated and open work", () => {
    const board = render({ submissions: 3, evaluated: 2 }, { role: "MENTOR" });
    expect(board).toContain("2 evaluated");
    expect(board).toContain("1 under review");
    expect(board).not.toContain("Evaluated,");
  });
});

describe("the list", () => {
  it("is filtered by the server", () => {
    render({}, { search: "filter=reviewed&course=course-1" });
    expect(listAssignments.mock.lastCall?.[0]).toMatchObject({
      courseId: "course-1",
      filter: "reviewed",
      page: 1,
    });
    render({}, { search: "filter=unknown" });
    expect(listAssignments.mock.lastCall?.[0]).toMatchObject({
      courseId: undefined,
      filter: "all",
    });
  });

  it("offers pages only when there is more than one", () => {
    expect(render({})).not.toContain("Rows per page");
    expect(render({}, { totalPages: 2 })).toContain("Rows per page");
  });
});
