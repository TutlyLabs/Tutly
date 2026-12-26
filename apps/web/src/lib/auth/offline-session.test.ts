import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { keepSessionOffline } from "./offline-session";

const NOW = Date.parse("2026-12-26T12:00:00Z");
const DAY = 24 * 60 * 60_000;

type Store = Parameters<typeof keepSessionOffline>[0];
type State = ReturnType<Store["get"]>;

function createStore() {
  let state: State = { data: null, error: null, isPending: true };
  const listeners = new Set<(state: State) => void>();
  return {
    get: () => state,
    set(next: State) {
      state = next;
      listeners.forEach((listener) => listener(next));
    },
    listen(listener: (state: State) => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

const session = (more = {}): NonNullable<State["data"]> => ({
  user: { name: "Ananya" },
  session: { expiresAt: new Date(NOW + 7 * DAY), ...more },
});
const answer = (data: State["data"], error: State["error"] = null): State => ({
  data,
  error,
  isPending: false,
});
const NO_CONNECTION = Object.assign(new TypeError("Failed to fetch"));

/** The app is opened again, and this is what the server says. */
const openWith = (state: State, at = NOW) => {
  const store = createStore();
  keepSessionOffline(store, () => at);
  store.set(state);
  return store.get().data;
};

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
  expect(openWith(answer(null, NO_CONNECTION))).toBeNull();
  openWith(answer(session()));
  expect(openWith(answer(null, NO_CONNECTION))).toEqual(session());
  expect(openWith(answer(null, { status: 503 }))).toEqual(session());
});

it("believes the server when it says no", () => {
  openWith(answer(session()));
  expect(openWith(answer(null, { status: 401 }))).toBeNull();
  expect(openWith(answer(null, { status: 429 }))).toBeNull();
  // Signed out, here or on another device.
  expect(openWith(answer(null))).toBeNull();
  expect(openWith(answer(null, NO_CONNECTION))).toBeNull();
});

it("ends with the session", () => {
  openWith(answer(session()));
  const later = NOW + 8 * DAY;
  expect(openWith(answer(null, NO_CONNECTION), later)).toBeNull();
});

it("does not keep a session of staff who are signed in as somebody", () => {
  openWith(answer(session({ impersonatedBy: "staff" })));
  expect(openWith(answer(null, NO_CONNECTION))).toBeNull();
});
