import { AsyncLocalStorage } from "node:async_hooks";

export interface RequestContext {
  requestId?: string;
  userId?: string;
  organizationId?: string;
}

// Shared through globalThis because Next.js bundles this module more than once.
const STORE_KEY = Symbol.for("tutly.logger.context");

type Store = AsyncLocalStorage<RequestContext>;

const holder = globalThis as unknown as Record<symbol, Store | undefined>;

const store: Store = (holder[STORE_KEY] ??= new AsyncLocalStorage<RequestContext>());

export function getRequestContext(): RequestContext {
  return store.getStore() ?? {};
}

function defined(context: RequestContext): RequestContext {
  return Object.fromEntries(
    Object.entries(context).filter(([, value]) => typeof value === "string" && value !== ""),
  );
}

/** Fields already set by an outer scope are kept unless overridden. */
export function runWithRequestContext<T>(context: RequestContext, fn: () => T): T {
  return store.run({ ...getRequestContext(), ...defined(context) }, fn);
}
