import { createOutboundFetch } from "../outbound";

const isBlockedOrDown = (status: number) =>
  status >= 500 || status === 429 || status === 403;

/** Rejects when the platform is down or refuses us, never for a bad handle. */
export function createPlatformFetch(service: string) {
  const outboundFetch = createOutboundFetch({
    service,
    timeoutMs: 6_000,
    isFailure: isBlockedOrDown,
  });

  return async (url: string, init?: RequestInit): Promise<Response> => {
    const response = await outboundFetch(url, init);
    if (isBlockedOrDown(response.status)) {
      await response.body?.cancel();
      throw new Error(`${service} answered with status ${response.status}`);
    }
    return response;
  };
}
