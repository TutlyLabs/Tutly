import { execFileSync } from "node:child_process";
import { beforeAll, describe, expect, it, vi } from "vitest";

import type { Projects } from "./projects.js";

const IMAGE = "tutly-network-test";

/**
 * Speaks like the browser image. As results it gives back what it can reach,
 * before and after the hidden tests have come in.
 */
const DRIVER = `
const { createInterface } = require("node:readline");
const { connect } = require("node:net");
const { lookup } = require("node:dns");
const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
const next = async () => JSON.parse((await lines.next()).value);
const say = (message) => console.log(JSON.stringify(message));
const reaches = (host) => new Promise((resolve) => {
  const socket = connect({ host, port: 53, timeout: 3000 });
  socket.on("connect", () => resolve(true));
  socket.on("error", () => resolve(false));
  socket.on("timeout", () => resolve(false));
});
const finds = () => new Promise((resolve) => lookup("example.com", (error) => resolve(!error)));
const report = async (path, got) => ({ ok: true, testsByPath: { [path]: [
  { name: "network " + ((await reaches("1.1.1.1")) || (await finds()) ? "open" : "closed"), status: "pass" },
  { name: "has " + Object.keys(got).join(), status: "pass" },
] } });
(async () => {
  const first = await next();
  await say({ visible: await report("/a.test.js", first.visible.files) });
  if (first.hasHidden) {
    await say({ isReady: true });
    const { hidden } = await next();
    await say({ hidden: await report("/b.test.js", hidden.files) });
  }
  process.exit(0);
})();`;

const canUseDocker = () => {
  try {
    execFileSync("docker", ["info"], { stdio: "ignore", timeout: 10_000 });
    return true;
  } catch {
    return false;
  }
};

describe.skipIf(!process.env.CI && !canUseDocker())("a container", () => {
  beforeAll(() => {
    execFileSync("docker", ["build", "-q", "-t", IMAGE, "-"], {
      input: `FROM node:22-alpine\nENTRYPOINT ["node", "-e", ${JSON.stringify(DRIVER)}]`,
      stdio: ["pipe", "ignore", "pipe"],
    });
    for (const [name, value] of Object.entries({
      TEST_RUNNER_SECRET: "only-for-this-test",
      WEB_BASE_URL: "http://localhost:3000",
      DATABASE_URL: "postgresql://localhost/none",
      BROWSER_IMAGE: IMAGE,
      LOG_LEVEL: "error",
    })) {
      vi.stubEnv(name, value);
    }
  }, 120_000);

  const project = (path: string) => ({ files: { [path]: { code: "" } } });
  const run = async (projects: Projects) => {
    const { containerNameOf, runBrowser } = await import("./browser-runner.js");
    const outcome = await runBrowser(projects, containerNameOf("network-test"));
    if (outcome.kind !== "completed") throw new Error(outcome.kind);
    return outcome.report.results.map(
      ({ title, visibility }) => `${visibility}: ${title}`,
    );
  };

  it("gets the hidden tests only after its network is gone", async () => {
    expect(
      await run({
        visible: project("/seen.js"),
        hidden: project("/secret.js"),
      }),
    ).toEqual([
      "VISIBLE: /a.test.js > network open",
      "VISIBLE: /a.test.js > has /seen.js",
      "HIDDEN: /b.test.js > network closed",
      "HIDDEN: /b.test.js > has /secret.js",
    ]);
  });

  it("does one run when there are none", async () => {
    expect(await run({ visible: project("/seen.js"), hidden: null })).toEqual([
      "VISIBLE: /a.test.js > network open",
      "VISIBLE: /a.test.js > has /seen.js",
    ]);
  });
});
