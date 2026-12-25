import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

const mutation = vi.hoisted(() => ({
  useMutation: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("@/hooks/use-refresh", () => ({ useRefresh: () => vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/trpc/react", () => ({
  api: {
    points: { addPoints: mutation },
    submissions: { addOverallFeedback: mutation, deleteSubmission: mutation },
    reviews: { updateReview: mutation },
  },
}));
vi.mock("@/components/UserLink", () => ({ UserLink: () => null }));

import EvaluateSubmission from "./evaluateSubmission";

const cells = (points: { category: string; score: number }[]) => {
  const html = renderToStaticMarkup(
    <EvaluateSubmission
      showActions={false}
      submission={{
        id: "s1",
        points,
        submissionDate: new Date(0),
        enrolledUser: { username: "S26_001", user: { name: "Ananya" } },
      }}
    />,
  );
  return [...html.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((cell) => cell[1]);
};

it("shows a mark of zero, and NA only without a mark", () => {
  expect(cells([{ category: "OTHER", score: 0 }]).slice(3, 6)).toEqual([
    "0",
    "NA",
    "0",
  ]);
  expect(cells([]).slice(3, 6)).toEqual(["NA", "NA", "NA"]);
});
