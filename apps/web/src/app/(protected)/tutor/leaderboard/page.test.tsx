// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import TutorLeaderboardPage from "./page";

const now = vi.hoisted(() => ({
  role: "INSTRUCTOR",
  features: [] as string[],
  released: true as boolean | undefined,
}));

vi.mock("@/components/auth/ProtectedShell", () => ({
  useAuthSession: () => ({
    user: { username: "ONE", role: now.role, adminForCourses: [] },
  }),
}));
vi.mock("@/lib/use-look", () => ({ useLook: () => "new" }));
vi.mock("@/components/auth/Navigate", () => ({
  Navigate: ({ to }: { to: string }) => `to ${to}`,
}));
vi.mock("@/components/loader/PageLoader", () => ({ default: () => "wait" }));
vi.mock("@/components/league/StaffLeague", () => ({
  StaffLeague: () => "the page",
}));
vi.mock("./_components/leaderBoard", () => ({ default: () => null }));
vi.mock("@/trpc/react", () => {
  const answer = (data: unknown) => ({ data, isPending: data === undefined });
  return {
    api: {
      features: {
        mine: {
          useQuery: () => answer([{ courseId: "c1", features: now.features }]),
        },
        canSwitch: {
          useQuery: (_: unknown, { enabled }: { enabled: boolean }) =>
            answer(enabled ? now.released : undefined),
        },
      },
    },
  };
});

describe("the League of staff", () => {
  let root: Root;
  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const container = document.createElement("div");
    document.body.replaceChildren(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it.each([
    ["MENTOR", true, true, "the page"],
    ["MENTOR", false, true, "to /tutor/report"],
    ["INSTRUCTOR", false, true, "the page"],
    ["ADMIN", false, true, "the page"],
    ["INSTRUCTOR", false, false, "to /tutor/report"],
    ["INSTRUCTOR", true, false, "the page"],
    // Nobody is sent away before the answer is there.
    ["INSTRUCTOR", false, undefined, "wait"],
  ])(
    "for %s, with a League: %s, released: %s",
    async (role, isOn, released, expected) => {
      const features = isOn ? ["engagement.league"] : [];
      Object.assign(now, { role, features, released });
      await act(async () => root.render(<TutorLeaderboardPage />));
      expect(document.body.textContent).toBe(expected);
    },
  );
});
