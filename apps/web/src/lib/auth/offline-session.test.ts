import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { SessionState } from "./offline-session";
import { recallSession, rememberSession } from "./offline-session";

const NOW = Date.parse("2026-12-26T12:00:00Z");
const DAY = 24 * 60 * 60_000;

const session = (more = {}) => ({
  user: { name: "Ananya" },
  session: { expiresAt: new Date(NOW + 7 * DAY), ...more },
});
const state = (
  data: ReturnType<typeof session> | null,
  error: SessionState["error"] = null,
) => ({ data, error, isPending: false });

/** The auth client gives a failed request the status 500. */
const NO_CONNECTION: SessionState["error"] = { status: 500 };
const offline = (now = NOW) => recallSession(state(null, NO_CONNECTION), now);

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
    removeItem: (key: string) => kept.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

it("goes on with the last person when the server cannot be reached", () => {
  expect(offline()).toBeNull();
  rememberSession(state(session()));
  expect(offline()).toEqual(session());
  expect(recallSession(state(null, { status: 503 }), NOW)).toEqual(session());
  // A failure forgets nothing.
  rememberSession(state(null, NO_CONNECTION));
  expect(offline()).toEqual(session());
});

it("waits for the server while it may still answer", () => {
  rememberSession(state(session()));
  const waiting = { data: null, error: null, isPending: true };
  rememberSession(waiting);
  expect(recallSession(waiting, NOW)).toBeNull();
  expect(offline()).toEqual(session());
});

it("believes the server when it says no", () => {
  rememberSession(state(session()));
  expect(recallSession(state(null, { status: 401 }), NOW)).toBeNull();
  expect(recallSession(state(null, { status: 429 }), NOW)).toBeNull();
  // Signed out, here or on another device.
  expect(recallSession(state(null), NOW)).toBeNull();
  rememberSession(state(null));
  expect(offline()).toBeNull();
});

it("ends with the session", () => {
  rememberSession(state(session()));
  expect(offline(NOW + 8 * DAY)).toBeNull();
});

it("does not keep a session of staff who are signed in as somebody", () => {
  rememberSession(state(session({ impersonatedBy: "staff" })));
  expect(offline()).toBeNull();
});
