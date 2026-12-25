import { afterEach, describe, expect, it } from "vitest";

import {
  BASE_SECURITY_HEADERS,
  buildContentSecurityPolicy,
  cspEnforced,
  documentSecurityHeaders,
  OWN_HOST_PATTERN,
  strictTransportSecurity,
} from "./security-headers";

const ENV_KEYS = [
  "CSP_ENFORCE",
  "CSP_REPORT_URI",
  "NEXT_PUBLIC_SANDPACK_BUNDLER_URL",
  "NEXT_PUBLIC_PREVIEW_ORIGIN",
];

afterEach(() => {
  for (const key of ENV_KEYS) delete process.env[key];
});

function directives(policy: string) {
  return Object.fromEntries(
    policy.split("; ").map((part) => {
      const [name, ...values] = part.split(" ");
      return [name, values];
    }),
  );
}

describe("base headers", () => {
  it("sets the protections the sign-in page was missing", () => {
    const byKey = Object.fromEntries(
      BASE_SECURITY_HEADERS.map((h) => [h.key, h.value]),
    );
    expect(byKey["X-Content-Type-Options"]).toBe("nosniff");
    expect(byKey["X-Frame-Options"]).toBe("SAMEORIGIN");
    expect(byKey["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
  });
});

describe("HSTS", () => {
  it("adds includeSubDomains and preload only for our own hosts", () => {
    expect(strictTransportSecurity(true)).toBe(
      "max-age=63072000; includeSubDomains; preload",
    );
    expect(strictTransportSecurity(false)).toBe("max-age=63072000");
  });

  it("matches our hosts but not a college's own domain", () => {
    const own = new RegExp(`^(?:${OWN_HOST_PATTERN})$`);
    expect(own.test("tutly.in")).toBe(true);
    expect(own.test("learn.tutly.in")).toBe(true);
    expect(own.test("app.staging.tutly.in")).toBe(true);
    expect(own.test("college.edu")).toBe(false);
    expect(own.test("tutly.in.evil.com")).toBe(false);
    expect(own.test("nottutly.in")).toBe(false);
  });
});

describe("content security policy", () => {
  it("defaults to report-only and flips with one variable", () => {
    expect(cspEnforced()).toBe(false);
    expect(documentSecurityHeaders().map((h) => h.key)).toContain(
      "Content-Security-Policy-Report-Only",
    );
    process.env.CSP_ENFORCE = "true";
    expect(cspEnforced()).toBe(true);
    expect(documentSecurityHeaders().map((h) => h.key)).toContain(
      "Content-Security-Policy",
    );
  });

  it("locks down objects, base and framing by default", () => {
    const d = directives(buildContentSecurityPolicy());
    expect(d["default-src"]).toEqual(["'self'"]);
    expect(d["object-src"]).toEqual(["'none'"]);
    expect(d["base-uri"]).toEqual(["'self'"]);
    expect(d["frame-ancestors"]).toEqual(["'self'"]);
    expect(d["form-action"]).toEqual(["'self'"]);
  });

  it("allows the playground's workers and the class video hosts", () => {
    const d = directives(buildContentSecurityPolicy());
    expect(d["worker-src"]).toContain("blob:");
    expect(d["script-src"]).toContain("'unsafe-eval'");
    expect(d["frame-src"]).toContain("https://www.youtube.com");
    expect(d["frame-src"]).toContain("https://*.codesandbox.io");
  });

  it("allows the YouTube player script and the Crisp chat assets", () => {
    const d = directives(buildContentSecurityPolicy());
    expect(d["script-src"]).toContain("https://www.youtube.com");
    expect(d["script-src"]).toContain("https://client.crisp.chat");
    expect(d["style-src"]).toContain("https://client.crisp.chat");
    expect(d["font-src"]).toContain("https://client.crisp.chat");
  });

  it("adds a configured preview origin to frame and connect", () => {
    process.env.NEXT_PUBLIC_PREVIEW_ORIGIN = "https://sandbox.example.com";
    const d = directives(buildContentSecurityPolicy());
    expect(d["frame-src"]).toContain("https://sandbox.example.com");
    expect(d["connect-src"]).toContain("https://sandbox.example.com");
  });

  it("stays same-origin when no preview origin is set", () => {
    const d = directives(buildContentSecurityPolicy());
    expect(d["frame-src"]).not.toContain("undefined");
    expect(d["frame-src"]).not.toContain("null");
  });

  it("appends a report endpoint when configured", () => {
    process.env.CSP_REPORT_URI = "https://csp.example.com/report";
    expect(buildContentSecurityPolicy()).toContain(
      "report-uri https://csp.example.com/report",
    );
  });
});
