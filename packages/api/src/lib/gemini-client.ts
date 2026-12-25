import { createOutboundFetch } from "./outbound";

export const geminiFetch = createOutboundFetch({
  service: "The AI service",
  timeoutMs: 30_000,
});
