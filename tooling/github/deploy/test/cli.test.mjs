import assert from "node:assert/strict";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";

import { main } from "../cli.mjs";

// Stands in for `docker buildx imagetools`, backed by a JSON file of tags.
const FAKE_DOCKER = `#!/usr/bin/env node
const fs = require("node:fs");
const file = process.env.FAKE_REGISTRY;
const state = JSON.parse(fs.readFileSync(file, "utf8"));
const [, , , , command, ...rest] = process.argv;
if (/[A-Z]/.test(rest.find((arg) => arg.includes("/")))) {
  console.error("invalid reference format: repository name must be lowercase");
  process.exit(1);
}
if (command === "create") {
  const [, to, from] = rest;
  state.tags[to.split(":").pop()] = from.split("@")[1];
  fs.writeFileSync(file, JSON.stringify(state));
} else {
  const digest = state.tags[rest[0].split(":").pop()];
  if (!digest) { console.error("ERROR: " + rest[0] + ": not found"); process.exit(1); }
  if (rest[2] !== "{{json .}}") { console.log("Name: a report, not the field"); process.exit(0); }
  const image = { config: { Labels: { "org.opencontainers.image.revision": state.revisions[digest] } } };
  console.log(JSON.stringify({ manifest: { digest }, image: { "linux/amd64": image } }));
}
`;

const A = `sha256:${"a".repeat(64)}`;
const B = `sha256:${"b".repeat(64)}`;
const options = { pollMs: 5, deadlineMs: 1_500, outageMs: 300, confirmations: 2, soakMs: 30 };
const same = async () => ({ changed: false, safe: true, breaking: [] });

let dir;
let server;
let app;
let env;
let originalPath;

const tags = async () => JSON.parse(await readFile(env.FAKE_REGISTRY, "utf8")).tags;
const run = (extra = {}, compare = same) => {
  const lines = [];
  return main({ ...env, ...extra }, { compare, options, log: (line) => lines.push(line) }).then(
    (result) => ({ result, lines }),
    (error) => ({ error, lines }),
  );
};

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "deploy-"));
  await writeFile(path.join(dir, "docker"), FAKE_DOCKER);
  await chmod(path.join(dir, "docker"), 0o755);
  const registry = path.join(dir, "registry.json");
  await writeFile(
    registry,
    JSON.stringify({
      tags: { latest: A, "known-good": A, "2.0.0": B },
      revisions: { [A]: "rev-a", [B]: "rev-b" },
    }),
  );

  app = { version: "rev-a", deploys: 0, breakApi: false, blocked: false, auth: [], probes: [] };
  server = http.createServer(async (req, res) => {
    const send = (status, body) => res.writeHead(status).end(body);
    if (req.url === "/hook") {
      app.auth.push(req.headers.authorization);
      app.deploys += 1;
      const state = JSON.parse(await readFile(registry, "utf8"));
      app.version = state.revisions[state.tags.latest];
      return send(200, "{}");
    }
    app.probes.push(req.headers["x-deploy-probe"]);
    if (app.blocked) return send(403, "<html>Access denied</html>");
    if (req.url === "/api/health/ready") {
      return send(200, JSON.stringify({ status: "ok", version: app.reports?.[app.version] ?? app.version }));
    }
    if (req.url === "/sign-in") return send(200, "<html></html>");
    if (req.url === "/api/auth/get-session") return send(200, "null");
    if (req.url.startsWith("/api/trpc/users.getPublicProfile")) {
      return app.breakApi && app.version === "rev-b"
        ? send(500, "INTERNAL_SERVER_ERROR")
        : send(200, '{"result":{"data":{"json":null}}}');
    }
    return send(401, "UNAUTHORIZED");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  originalPath = process.env.PATH;
  process.env.PATH = `${dir}:${originalPath}`;
  process.env.FAKE_REGISTRY = registry;
  env = {
    FAKE_REGISTRY: registry,
    IMAGE: "registry.test/TutlyLabs/web",
    IMAGE_TAG: "2.0.0",
    DEPLOY_WEBHOOKS: `${baseUrl}/hook`,
    DEPLOY_TOKEN: "token",
    VERIFY_URL: baseUrl,
    PROBE_TOKEN: "let-me-in",
  };
});

afterEach(async () => {
  process.env.PATH = originalPath;
  delete process.env.FAKE_REGISTRY;
  await new Promise((resolve) => server.close(resolve));
  await rm(dir, { recursive: true, force: true });
});

describe("deploy command", () => {
  it("deploys, verifies and records the image", async () => {
    const { result, error } = await run();
    assert.equal(error, undefined);
    assert.equal(result, "verified");
    assert.deepEqual(await tags(), {
      latest: B,
      "known-good": B,
      "2.0.0": B,
    });
    assert.deepEqual(app.auth, ["Bearer token"]);
    assert.ok(app.probes.every((token) => token === "let-me-in"));
  });

  it("puts the previous image back when the API is broken", async () => {
    app.breakApi = true;
    const { error } = await run();
    assert.equal(error.rolledBack, true);
    assert.equal(app.version, "rev-a");
    assert.equal(app.deploys, 2);
    assert.equal((await tags()).latest, A);
  });

  it("rolls back to a release that was built without a version", async () => {
    app.breakApi = true;
    app.reports = { "rev-a": "dev" };
    app.version = "rev-a";
    const { error } = await run();
    assert.equal(error.rolledBack, true);
    assert.equal((await tags()).latest, A);
  });

  it("changes nothing when the health check cannot be reached", async () => {
    app.blocked = true;
    const { error } = await run();
    assert.match(error.message, /Nothing was deployed/);
    assert.equal(app.deploys, 0);
    assert.equal((await tags()).latest, A);
  });

  it("refuses a breaking schema change unless told otherwise", async () => {
    const breaks = async () => ({ changed: true, safe: false, breaking: ["DROP TABLE x"] });
    const refused = await run({}, breaks);
    assert.match(refused.error.message, /allow_breaking_schema/);
    assert.equal(app.deploys, 0);

    const allowed = await run({ ALLOW_BREAKING_SCHEMA: "true" }, breaks);
    assert.equal(allowed.result, "verified");
  });

  it("compares schemas the other way round for a manual rollback", async () => {
    const calls = [];
    await run({ MODE: "rollback" }, async (...args) => (calls.push(args), same()));
    assert.deepEqual(calls, [["rev-b", "rev-a"]]);
  });

  it("still deploys, with a warning, until a verify URL is configured", async () => {
    const { result, lines } = await run({ VERIFY_URL: "" });
    assert.equal(result, "unverified");
    assert.equal(app.deploys, 1);
    assert.ok(lines.some((line) => line.startsWith("::warning::")));
  });

  it("never prints the webhook or token", async () => {
    app.breakApi = true;
    const { lines, error } = await run();
    const output = [...lines, error.message].join("\n");
    assert.ok(!output.includes("/hook") && !output.includes("Bearer") && !output.includes("let-me-in"));
  });

  it("moves no tag when the service has no webhook", async () => {
    for (const mode of ["deploy", "rollback"]) {
      const { error } = await run({ MODE: mode, DEPLOY_WEBHOOKS: " " });
      assert.match(error.message, /no deploy webhook/);
      assert.equal((await tags()).latest, A);
      assert.equal(app.deploys, 0);
    }
  });

  it("rejects an unknown image tag before doing anything", async () => {
    const { error } = await run({ IMAGE_TAG: "9.9.9" });
    assert.match(error.message, /does not exist/);
    assert.equal(app.deploys, 0);
  });
});
