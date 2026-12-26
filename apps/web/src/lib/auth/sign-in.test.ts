import { describe, expect, it, vi } from "vitest";

const signIn = vi.hoisted(() => ({ email: vi.fn(), username: vi.fn() }));
vi.mock("@/server/auth/client", () => ({ authClient: { signIn } }));

import {
  otherServiceProblem,
  signInProblem,
  signInWithPassword,
} from "./sign-in";

describe("signing in", () => {
  it("takes a roll number or an email address in the same field", () => {
    void signInWithPassword("26BSN001", "secret");
    void signInWithPassword("asha@example.test", "secret");
    expect(signIn.username.mock.lastCall?.[0]).toMatchObject({
      username: "26BSN001",
    });
    expect(signIn.email.mock.lastCall?.[0]).toMatchObject({
      email: "asha@example.test",
    });
  });

  it.each([400, 401, 422])(
    "never says which of the two is wrong (%i)",
    (status) => {
      const error = { status, message: "User not found" };
      expect(signInProblem("26BSN001", error)).toBe(
        "The number or the password is not right.",
      );
      expect(signInProblem("asha@example.test", error)).toBe(
        "The email address or the password is not right.",
      );
    },
  );

  it("says how long to wait, and keeps details of a crash inside", () => {
    const wait = "Too many requests. Please try again in 2 minutes.";
    expect(signInProblem("a", { status: 429, message: wait })).toBe(wait);
    expect(signInProblem("a", { status: 500, message: "db: x" })).toBe(
      "Could not sign in. Check your connection and try again.",
    );
  });

  it("stays quiet when somebody turned back at the other service", () => {
    expect(otherServiceProblem("access_denied")).toBeUndefined();
    expect(otherServiceProblem("signup_disabled")).toContain("roll number");
    expect(otherServiceProblem("WAY_IN_IS_OFF")).toContain("Your college");
  });
});
