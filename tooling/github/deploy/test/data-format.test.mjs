import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";

import { compareReleases } from "../schema-diff.mjs";

const formats = { old: null, readsBoth: [2, 1], writesNew: [2, 2] };
const revisions = {};
const cwd = process.cwd();
let repo;

before(() => {
  repo = mkdtempSync(path.join(tmpdir(), "format-"));
  process.chdir(repo);
  const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
  git("init", "-q");
  mkdirSync("packages/db/prisma", { recursive: true });
  mkdirSync("tooling/github/deploy", { recursive: true });
  writeFileSync("packages/db/prisma/schema.prisma", "// unchanged\n");
  for (const [name, format] of Object.entries(formats)) {
    if (format) {
      const [reads, writes] = format;
      writeFileSync("tooling/github/deploy/data-format.json", JSON.stringify({ reads, writes }));
    }
    git("add", "-A");
    git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", name);
    revisions[name] = git("rev-parse", "HEAD");
  }
});

after(() => {
  process.chdir(cwd);
  rmSync(repo, { recursive: true, force: true });
});

const safe = async (older, newer) =>
  (await compareReleases(revisions[older], revisions[newer])).safe;

describe("stored data formats", () => {
  it("allows each step of a change split over two releases", async () => {
    assert.equal(await safe("old", "readsBoth"), true);
    assert.equal(await safe("readsBoth", "writesNew"), true);
  });

  it("stops a jump past the release that reads both", async () => {
    const result = await compareReleases(revisions.old, revisions.writesNew);
    assert.equal(result.safe, false);
    assert.match(result.breaking[0], /writes format 2, but the older version reads up to 1/);
  });
});
