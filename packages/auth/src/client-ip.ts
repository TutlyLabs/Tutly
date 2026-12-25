import { getIPFromHeader } from "@better-auth/core/utils/ip";

/** Set by `withClientIp`; any value the caller sent is discarded. */
export const CLIENT_IP_HEADER = "x-tutly-client-ip";

const PRIVATE_RANGES = [
  "10.0.0.0/8",
  "172.16.0.0/12",
  "192.168.0.0/16",
  "127.0.0.0/8",
  "::1/128",
  "fc00::/7",
];

/** Published at https://www.cloudflare.com/ips */
const CLOUDFLARE_RANGES = [
  "173.245.48.0/20",
  "103.21.244.0/22",
  "103.22.200.0/22",
  "103.31.4.0/22",
  "141.101.64.0/18",
  "108.162.192.0/18",
  "190.93.240.0/20",
  "188.114.96.0/20",
  "197.234.240.0/22",
  "198.41.128.0/17",
  "162.158.0.0/15",
  "104.16.0.0/13",
  "104.24.0.0/14",
  "172.64.0.0/13",
  "131.0.72.0/22",
  "2400:cb00::/32",
  "2606:4700::/32",
  "2803:f800::/32",
  "2405:b500::/32",
  "2405:8100::/32",
  "2a06:98c0::/29",
  "2c0f:f248::/32",
];

const TRUSTED_RANGES = [...PRIVATE_RANGES, ...CLOUDFLARE_RANGES];

/**
 * The caller's address, or null when it cannot be known.
 *
 * Proxies append on the right, so the first untrusted hop from that side is the
 * real peer whatever the caller sent. `cf-connecting-ip` is read only when every
 * hop is trusted, because a direct caller can set it.
 */
export function resolveClientIp(headers: Headers): string | null {
  const chain = headers.get("x-forwarded-for") ?? headers.get("x-real-ip");
  if (!chain) return null;

  const peer = getIPFromHeader(chain, { trustedProxies: TRUSTED_RANGES });
  if (peer) return peer;

  const reported = headers.get("cf-connecting-ip");
  return reported ? getIPFromHeader(reported) : null;
}

/** A copy of `request` whose `CLIENT_IP_HEADER` can be trusted. */
export function withClientIp(request: Request): Request {
  const headers = new Headers(request.headers);
  headers.delete(CLIENT_IP_HEADER);
  const address = resolveClientIp(headers);
  if (address) headers.set(CLIENT_IP_HEADER, address);
  return new Request(request, { headers });
}
