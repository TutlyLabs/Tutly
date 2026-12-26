import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const API_DIR = join(HERE, "../../app/api");

// Routes that carry no cappable user session. Adding a route forces a choice:
// call temporaryPasswordBlock, or land here with a reason.
const EXEMPT = new Set([
  "auth/[...all]/route.ts", // Better Auth: sign-out and setting a password live here
  "trpc/[trpc]/route.ts", // the tRPC protectedProcedure gate caps per call
  "cli/latest-version/route.ts", // public
  "health/[probe]/route.ts", // public
  "test-runner/callback/route.ts", // runner service secret, no user
  "test-runner/claim/route.ts", // runner service secret, no user
  "vscode/verify/route.ts", // one-off token, no user session
]);

function routeFiles(dir: string, prefix = ""): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      out.push(...routeFiles(join(dir, entry.name), rel));
    } else if (entry.name === "route.ts") {
      out.push(rel);
    }
  }
  return out;
}

describe("temporary-password gate", () => {
  const files = routeFiles(API_DIR);

  it("sees the api routes", () => {
    expect(files.length).toBeGreaterThan(5);
  });

  it.each(files)("%s is capped or exempt", (file) => {
    if (EXEMPT.has(file)) return;
    const source = readFileSync(join(API_DIR, file), "utf8");
    expect(
      source.includes("temporaryPasswordBlock"),
      `${file} must call temporaryPasswordBlock, or be added to EXEMPT with a reason`,
    ).toBe(true);
  });
});
