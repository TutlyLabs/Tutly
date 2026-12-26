import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ passwordState: "ok", impersonatedBy: "" }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/components/shell", () => ({ AppShellLoading: () => null }));
vi.mock("@/hooks/use-logout", () => ({ useLogout: () => vi.fn() }));
vi.mock("@/server/auth/client", () => ({
  authClient: {
    useSession: () => ({
      isPending: false,
      data: {
        user: {
          name: "Asha",
          username: "ASHA_1",
          passwordState: session.passwordState,
        },
        session: { impersonatedBy: session.impersonatedBy },
      },
    }),
  },
}));
vi.mock("@/trpc/react", () => ({
  api: {
    users: {
      setInitialPassword: { useMutation: () => ({ mutateAsync: vi.fn() }) },
    },
  },
}));

import { ProtectedShell } from "./ProtectedShell";

const render = (passwordState: string, impersonatedBy = "") => {
  Object.assign(session, { passwordState, impersonatedBy });
  return renderToStaticMarkup(<ProtectedShell>the app</ProtectedShell>);
};

describe("ProtectedShell", () => {
  it("shows the app to a person with an own password", () => {
    expect(render("ok")).toBe("the app");
  });

  it("asks for an own password after the first one", () => {
    const page = render("temporary");
    expect(page).toContain("Choose your own password");
    expect(page).not.toContain("the app");
  });

  it("offers no form when the first password has run out", () => {
    const page = render("expired");
    expect(page).toContain("Your college can make you a new one");
    expect(page).not.toContain("<form");
  });

  it("never lets staff choose the password of somebody else", () => {
    const page = render("temporary", "staff-1");
    expect(page).toContain("Asha has not signed in yet");
    expect(page).not.toContain("<form");
  });
});
