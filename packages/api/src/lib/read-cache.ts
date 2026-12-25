import type { CacheAudience, CacheParam } from "@tutly/redis";
import { getCache } from "@tutly/redis";

import type { AuthedSessionContext, TRPCContext } from "../trpc";
import { courseTag } from "./cache-invalidation";

type AuthedContext = TRPCContext & { session: AuthedSessionContext };

interface CacheOptions<TInput> {
  ttlSeconds: number;
  /** Runs on every call, cached or not. Must throw when access is denied. */
  authorize: (ctx: AuthedContext, input: TInput) => Promise<unknown>;
  courses: (input: TInput) => readonly string[];
  /**
   * Without this, every user has their own entry. With it, one entry serves
   * everyone in the same organisation and role for whom it returns the same
   * values, so it must name everything about the viewer that the result uses.
   */
  sharedBy?: (
    ctx: AuthedContext,
    input: TInput,
  ) => Record<string, CacheParam> | Promise<Record<string, CacheParam>>;
}

/**
 * Procedure middleware that keeps the result in Redis until it expires or a
 * course it belongs to changes. The whole input is always part of the key.
 */
export function cacheCourseRead<TInput extends object>({
  ttlSeconds,
  authorize,
  courses,
  sharedBy,
}: CacheOptions<TInput>) {
  return async function cacheMiddleware<TResult extends { ok: boolean }>(opts: {
    ctx: AuthedContext;
    input: TInput;
    path: string;
    next: () => Promise<TResult>;
  }): Promise<TResult> {
    const { ctx, input, path, next } = opts;
    await authorize(ctx, input);

    const { id: userId, organizationId, role } = ctx.session.user;
    const shared =
      sharedBy && organizationId ? await sharedBy(ctx, input) : null;
    const audience: CacheAudience =
      shared && organizationId
        ? { kind: "organization", organizationId, role }
        : { kind: "user", organizationId, role, userId };

    const data = await getCache().read(
      {
        name: path,
        audience,
        params: {
          ...shared,
          input: JSON.stringify(sortKeys(input)),
          // A new release may calculate or shape the result differently.
          release: process.env.APP_VERSION,
        },
        tags: courses(input).map(courseTag),
        ttlSeconds,
      },
      async () => {
        const result = await next();
        if (!result.ok) throw (result as unknown as { error: Error }).error;
        return (result as unknown as { data: unknown }).data;
      },
    );
    return { ok: true, data, ctx, marker: "middlewareMarker" } as never;
  };
}

function sortKeys(input: object): Array<[string, unknown]> {
  return Object.entries(input)
    .filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : 1));
}
