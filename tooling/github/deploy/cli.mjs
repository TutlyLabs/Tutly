import { appendFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

import { deploy, DeployError } from "./rollout.mjs";
import { compareReleases } from "./schema-diff.mjs";
import { clock, createProbe, createRegistry, createSmoke, createTrigger } from "./world.mjs";

const LIVE_TAG = "latest";
const GOOD_TAG = "known-good";

function required(env, name, missing = `${name} is not set`) {
  const value = env[name]?.trim();
  if (!value) throw new DeployError(`Nothing was deployed: ${missing}`);
  return value;
}

async function checkSchema({ mode, next, previous, allowBreaking, compare, log }) {
  if (!previous?.version || !next.version) {
    log("The previous revision is unknown, so the schema was not compared");
    return Boolean(previous);
  }
  const older = mode === "rollback" ? next.version : previous.version;
  const newer = mode === "rollback" ? previous.version : next.version;
  const { changed, safe, breaking } = await compare(older, newer);
  log(
    changed
      ? `Database changed; ${safe ? "backward compatible" : "BREAKING"}`
      : "Database unchanged",
  );
  if (safe) return true;

  for (const statement of breaking) log(`  ${statement}`);
  if (!allowBreaking) {
    throw new DeployError(
      "The older version cannot run on what the newer one leaves in the database. Split the change over two releases; see docs/deploys.md. To go ahead without automatic rollback, run this workflow by hand with allow_breaking_schema.",
    );
  }
  return false;
}

export async function main(env, { compare = compareReleases, log = console.log, options } = {}) {
  const mode = env.MODE === "rollback" ? "rollback" : "deploy";
  const token = required(env, "DEPLOY_TOKEN");
  const triggers = required(
    env,
    "DEPLOY_WEBHOOKS",
    "this service has no deploy webhook. Add its secret to the repository first.",
  )
    .split(/\s+/)
    .filter(Boolean)
    .map((webhook) => createTrigger(webhook, token));
  const registry = createRegistry({
    image: required(env, "IMAGE").toLowerCase(),
    liveTag: LIVE_TAG,
    goodTag: GOOD_TAG,
  });

  const tag = required(env, "IMAGE_TAG");
  const next = await registry.resolve(tag);
  if (!next) throw new DeployError(`image tag ${tag} does not exist`);
  const previous = (await registry.resolve(GOOD_TAG)) ?? (await registry.resolve(LIVE_TAG));

  const rollbackSafe = await checkSchema({
    mode,
    next,
    previous,
    allowBreaking: env.ALLOW_BREAKING_SCHEMA === "true",
    compare,
    log,
  });

  const baseUrl = env.VERIFY_URL?.trim();
  if (!baseUrl) {
    await registry.promote(next.digest);
    for (const trigger of triggers) await trigger();
    log("::warning::DEPLOY_VERIFY_URL is not set, so this deploy was not verified");
    return "unverified";
  }

  const probeToken = env.PROBE_TOKEN?.trim();
  const probe = createProbe({ baseUrl, probeToken });
  const before = await probe();
  if (!before.reachable && env.FORCE !== "true") {
    throw new DeployError(
      `Nothing was deployed: the app does not answer this runner (${before.httpStatus ?? "no response"}). Either it is down, or the edge blocks the health check. Use force to deploy anyway.`,
    );
  }

  await deploy(
    { registry, triggers, probe, smoke: createSmoke({ baseUrl, probeToken, log }), clock, log },
    { next, previous, before, rollbackSafe, options },
  );
  return "verified";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const summary = (text) =>
    process.env.GITHUB_STEP_SUMMARY
      ? appendFile(process.env.GITHUB_STEP_SUMMARY, `${text}\n`)
      : undefined;
  try {
    await summary(`Deploy finished: ${await main(process.env)}`);
  } catch (error) {
    console.error(`::error::${error.message}`);
    await summary(`Deploy failed: ${error.message}`);
    process.exitCode = 1;
  }
}
