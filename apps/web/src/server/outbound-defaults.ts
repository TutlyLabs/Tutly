import { Agent, setGlobalDispatcher } from "undici";

/**
 * Deadlines for every `fetch` that sets none of its own, for example social
 * sign-in inside the auth library. Without them Node waits five minutes.
 */
export function setOutboundDefaults({
  connectMs = 10_000,
  headersMs = 60_000,
  bodyIdleMs = 60_000,
} = {}) {
  setGlobalDispatcher(
    new Agent({
      connect: { timeout: connectMs },
      headersTimeout: headersMs,
      bodyTimeout: bodyIdleMs,
    }),
  );
}
