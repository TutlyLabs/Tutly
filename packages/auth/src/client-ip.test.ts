import { describe, expect, it } from "vitest";

import { resolveClientIp } from "./client-ip";

const CLIENT = "203.0.113.7";
const ATTACKER = "198.51.100.9";
const EDGE = "172.68.10.20";

const resolve = (headers: Record<string, string>) =>
  resolveClientIp(new Headers(headers));

describe("resolveClientIp", () => {
  it("reads the client from a chain that ends at the edge", () => {
    expect(resolve({ "x-forwarded-for": `${CLIENT}, ${EDGE}` })).toBe(CLIENT);
  });

  it("uses the edge's header when the proxy only recorded the edge", () => {
    expect(
      resolve({ "x-forwarded-for": EDGE, "cf-connecting-ip": CLIENT }),
    ).toBe(CLIENT);
    expect(resolve({ "x-real-ip": EDGE, "cf-connecting-ip": CLIENT })).toBe(
      CLIENT,
    );
  });

  it("skips internal hops", () => {
    expect(resolve({ "x-forwarded-for": `${CLIENT}, ${EDGE}, 10.0.1.5` })).toBe(
      CLIENT,
    );
  });

  it("ignores addresses the caller put in the chain", () => {
    expect(
      resolve({ "x-forwarded-for": `1.2.3.4, 5.6.7.8, ${ATTACKER}` }),
    ).toBe(ATTACKER);
    expect(resolve({ "x-forwarded-for": `1.2.3.4, ${CLIENT}, ${EDGE}` })).toBe(
      CLIENT,
    );
  });

  it("ignores a forged edge header on a direct connection", () => {
    const forged = { "cf-connecting-ip": "1.2.3.4" };
    expect(resolve({ ...forged, "x-forwarded-for": ATTACKER })).toBe(ATTACKER);
    expect(
      resolve({ ...forged, "x-forwarded-for": `${EDGE}, ${ATTACKER}` }),
    ).toBe(ATTACKER);
    expect(
      resolve({ ...forged, "x-forwarded-for": `${ATTACKER}, 10.0.1.5` }),
    ).toBe(ATTACKER);
    expect(resolve(forged)).toBeNull();
  });

  it("groups an IPv6 household into one address", () => {
    const first = resolve({ "x-forwarded-for": "2001:db8:1:2::1" });
    expect(first).toBe(resolve({ "x-forwarded-for": "2001:db8:1:2::ffff" }));
    expect(first).not.toBe(resolve({ "x-forwarded-for": "2001:db8:1:3::1" }));
  });

  it("returns null when nothing trustworthy is known", () => {
    expect(resolve({})).toBeNull();
    expect(resolve({ "x-forwarded-for": "10.0.0.4" })).toBeNull();
    expect(resolve({ "x-forwarded-for": "not-an-ip" })).toBeNull();
  });
});
