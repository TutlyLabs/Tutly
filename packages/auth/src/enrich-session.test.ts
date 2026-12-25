import { describe, expect, it, vi } from "vitest";

import type { Db } from "@tutly/db";

import { enrichSession } from "./enrich-session";
import { hideTokenFromBrowser } from "./session";

const SESSION = { id: "session-1", token: "tok" } as never;
const USER = { id: "user-1" } as never;

function userRow(over: Record<string, unknown> = {}) {
  return {
    id: "user-1",
    username: "ANN",
    role: "STUDENT",
    organizationId: "org-1",
    organization: { id: "org-1" },
    adminForCourses: [],
    disabledAt: null,
    banned: false,
    banExpires: null,
    lastSeen: new Date(),
    oneTimePassword: "secret",
    sessions: [{ id: "session-1" }],
    ...over,
  };
}

function makeDb(row: Record<string, unknown> | null) {
  return {
    user: {
      findUnique: vi.fn().mockResolvedValue(row),
      update: vi.fn().mockResolvedValue({}),
    },
    session: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
  } as unknown as Db & {
    user: {
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    session: { deleteMany: ReturnType<typeof vi.fn> };
  };
}

const run = (db: Db, opts: Record<string, unknown> = {}) =>
  enrichSession({ db, user: USER, session: SESSION, ...opts });

describe("enrichSession", () => {
  it("returns the enriched user without secret or helper columns", async () => {
    const result = await run(makeDb(userRow()));
    expect(result.user?.role).toBe("STUDENT");
    expect(result.user?.organization).toEqual({ id: "org-1" });
    expect(result.user).not.toHaveProperty("oneTimePassword");
    expect(result.user).not.toHaveProperty("sessions");
    expect(result.session).toBe(SESSION);
  });

  it("signs out a missing user and a DB error", async () => {
    expect((await run(makeDb(null))).user).toBeNull();

    const db = makeDb(userRow());
    db.user.findUnique.mockRejectedValue(new Error("down"));
    const onError = vi.fn();
    const result = await run(db, { onError });
    expect(result.user).toBeNull();
    expect(onError).toHaveBeenCalledOnce();
  });

  it("drops every session of a disabled account", async () => {
    const db = makeDb(userRow({ disabledAt: new Date() }));
    expect((await run(db)).user).toBeNull();
    expect(db.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user-1" },
    });
  });

  it("honours an active ban but not an expired one", async () => {
    const banned = makeDb(
      userRow({ banned: true, banExpires: new Date(Date.now() + 1e6) }),
    );
    expect((await run(banned)).user).toBeNull();
    expect(banned.session.deleteMany).toHaveBeenCalled();

    const expired = makeDb(
      userRow({ banned: true, banExpires: new Date(Date.now() - 1e6) }),
    );
    expect((await run(expired)).user?.role).toBe("STUDENT");
    expect(expired.session.deleteMany).not.toHaveBeenCalled();
  });

  it("requires the session row only when asked", async () => {
    const gone = () => makeDb(userRow({ sessions: [] }));
    expect((await run(gone())).user?.role).toBe("STUDENT");
    expect((await run(gone(), { requireStoredSession: true })).user).toBeNull();
  });

  it("touches lastSeen for interactive sessions only when stale", async () => {
    const fresh = makeDb(userRow({ lastSeen: new Date() }));
    await run(fresh);
    expect(fresh.user.update).not.toHaveBeenCalled();

    const stale = makeDb(userRow({ lastSeen: new Date(Date.now() - 1e6) }));
    await run(stale);
    expect(stale.user.update).toHaveBeenCalled();

    const key = makeDb(userRow({ lastSeen: null }));
    await run(key, { touchLastSeen: false });
    expect(key.user.update).not.toHaveBeenCalled();
  });
});

describe("hideTokenFromBrowser", () => {
  const result = {
    user: { id: "u" },
    session: { id: "s", token: "tok" },
  } as never;

  it("blanks the token for an HTTP request", () => {
    expect(hideTokenFromBrowser(result, true).session?.token).toBe("");
  });

  it("keeps the token for an in-process caller", () => {
    expect(hideTokenFromBrowser(result, false).session?.token).toBe("tok");
  });

  it("passes an anonymous result through", () => {
    const anon = { user: null, session: null } as const;
    expect(hideTokenFromBrowser(anon, true)).toBe(anon);
  });
});
