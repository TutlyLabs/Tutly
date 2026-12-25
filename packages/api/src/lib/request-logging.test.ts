import { TRPCError } from "@trpc/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import type { TRPCContext } from "../trpc";
import {
  createCallerFactory,
  createTRPCRouter,
  protectedProcedure,
} from "../trpc";

type Line = [Record<string, unknown>, string];

const { lines, contexts, log } = vi.hoisted(() => {
  const lines: { level: string; args: Line }[] = [];
  const contexts: { requestId?: string }[] = [];
  const at =
    (level: string) =>
    (...args: Line) =>
      void lines.push({ level, args });
  return {
    lines,
    contexts,
    log: {
      debug: () => undefined,
      info: at("info"),
      warn: at("warn"),
      error: at("error"),
    },
  };
});

vi.mock("@tutly/db", () => ({ db: {} }));
vi.mock("@tutly/logger", async (load) => ({
  ...(await load<typeof import("@tutly/logger")>()),
  createLogger: () => log,
}));

const { getRequestContext, requestIdHeaders } = await import("@tutly/logger");

const router = createTRPCRouter({
  ok: protectedProcedure.input(z.object({ essay: z.string() })).query(() => {
    contexts.push({ ...getRequestContext() });
    return requestIdHeaders();
  }),
  crash: protectedProcedure.query(() => {
    throw new Error("db exploded");
  }),
  missing: protectedProcedure.query(() => {
    throw new TRPCError({ code: "NOT_FOUND" });
  }),
});

const caller = (requestId?: string) =>
  createCallerFactory(router)({
    db: {},
    session: {
      user: { id: "u-1", organizationId: "o-1", role: "STUDENT" },
      session: {},
    },
    token: null,
    source: "test",
    headers: new Headers(requestId ? { "x-request-id": requestId } : {}),
    authMethod: "session",
  } as unknown as TRPCContext);

beforeEach(() => {
  lines.length = 0;
  contexts.length = 0;
});

describe("procedure logging", () => {
  it("exposes the request, user and organisation id to everything inside", async () => {
    const forwarded = await caller("edge-id-123").ok({ essay: "private" });

    expect(contexts[0]).toEqual({
      requestId: "edge-id-123",
      userId: "u-1",
      organizationId: "o-1",
    });
    expect(forwarded).toEqual({ "x-request-id": "edge-id-123" });
  });

  it("logs one line with path and duration, and never the input", async () => {
    await caller("edge-id-123").ok({ essay: "private" });

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      level: "info",
      args: [
        { path: "ok", type: "query", durationMs: expect.any(Number) },
        "trpc request completed",
      ],
    });
    expect(JSON.stringify(lines)).not.toContain("private");
  });

  it("mints an id when the edge did not send a usable one", async () => {
    await caller().ok({ essay: "x" });
    await caller("bad id").ok({ essay: "x" });
    for (const { requestId } of contexts)
      expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("logs server faults as errors with the cause", async () => {
    await expect(caller().crash()).rejects.toThrow();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      level: "error",
      args: [
        {
          path: "crash",
          code: "INTERNAL_SERVER_ERROR",
          err: expect.any(Error),
        },
        "trpc request failed",
      ],
    });
  });

  it("logs client faults as warnings", async () => {
    await expect(caller().missing()).rejects.toThrow();
    expect(lines[0]).toMatchObject({
      level: "warn",
      args: [{ code: "NOT_FOUND" }, "trpc request rejected"],
    });
  });
});
