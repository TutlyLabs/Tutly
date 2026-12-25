export class DeployError extends Error {
  constructor(message, { rolledBack = false } = {}) {
    super(message);
    this.name = "DeployError";
    this.rolledBack = rolledBack;
  }
}

const DEFAULTS = {
  pollMs: 3_000,
  deadlineMs: 8 * 60_000,
  outageMs: 45_000,
  confirmations: 5,
  soakMs: 60_000,
};

/**
 * Watches the public endpoint until `done(samples)` holds. Fails early if the
 * app is down for longer than `outageMs`.
 */
async function watch({ probe, clock }, options, done, what) {
  const startedAt = clock.now();
  let lastHealthyAt = startedAt;
  const samples = [];
  for (;;) {
    const sample = await probe();
    samples.push(sample);
    if (sample.ok) lastHealthyAt = clock.now();
    if (done(samples)) return;
    if (clock.now() - lastHealthyAt > options.outageMs) {
      throw new DeployError(`the app stopped answering while waiting for ${what}`);
    }
    if (clock.now() - startedAt > options.deadlineMs) {
      const versions = [...new Set(samples.slice(-10).map((s) => s.version ?? "unknown"))];
      throw new DeployError(`gave up waiting for ${what}; still seeing ${versions.join(", ")}`);
    }
    await clock.sleep(options.pollMs);
  }
}

const serves = (sample, version) => sample.ok && sample.version === version;

const settledOn = (version, confirmations) => (samples) =>
  samples.length >= confirmations &&
  samples.slice(-confirmations).every((sample) => serves(sample, version));

/** One replica of several is enough: the rest still run the previous version. */
const appeared = (version, confirmations) => (samples) =>
  samples.filter((sample) => serves(sample, version)).length >= confirmations;

async function updateReplicas(world, options, version, touched) {
  const { triggers, log } = world;
  for (const [index, trigger] of triggers.entries()) {
    const last = index === triggers.length - 1;
    log(`Updating replica ${index + 1} of ${triggers.length}`);
    touched.add(trigger);
    await trigger();
    await watch(
      world,
      options,
      (last ? settledOn : appeared)(version, options.confirmations),
      `version ${version}`,
    );
  }
}

async function soak(world, options, version) {
  const until = world.clock.now() + options.soakMs;
  let failures = 0;
  while (world.clock.now() < until) {
    failures = serves(await world.probe(), version) ? 0 : failures + 1;
    if (failures >= 3) throw new DeployError("the app became unhealthy after the update");
    await world.clock.sleep(options.pollMs);
  }
}

/**
 * An older image may report no version, or a placeholder, so trust what the app
 * said before the deploy as much as the image label.
 */
function isPrevious({ previous, before, next }) {
  const known = [previous.version, before?.version].filter(Boolean);
  if (before && !before.version) {
    return (sample) => sample.reachable && sample.version !== next.version;
  }
  if (known.length === 0) return (sample) => sample.reachable;
  return (sample) => sample.ok && known.includes(sample.version);
}

async function rollBack(world, options, release, touched) {
  const { registry, log } = world;
  const { previous } = release;
  const wentBack = isPrevious(release);
  await registry.promote(previous.digest);

  const replicas = world.triggers.filter((trigger) => touched.has(trigger));
  const current = await world.probe();
  // The host keeps the old container when the new one never became healthy.
  if (replicas.length <= 1 && current.ok && wentBack(current)) {
    log(`Still serving ${current.version}; restored the image tag, nothing to redeploy`);
    return;
  }
  for (const trigger of replicas) await trigger();
  await watch(
    world,
    options,
    (samples) =>
      samples.length >= options.confirmations &&
      samples.slice(-options.confirmations).every(wentBack),
    "the previous version",
  );
}

/**
 * world: { registry: { promote(digest), markGood(digest) }, triggers, probe,
 * smoke, clock, log }. `probe` resolves to { ok, reachable, version }, and
 * `before` is what it said just before the deploy.
 */
export async function deploy(
  world,
  { next, previous, before, rollbackSafe, options: overrides },
) {
  const options = { ...DEFAULTS, ...overrides };
  const { registry, smoke, log } = world;
  const touched = new Set();

  try {
    await registry.promote(next.digest);
    await updateReplicas(world, options, next.version, touched);
    log("Running smoke tests");
    await smoke();
    log(`Watching for ${options.soakMs / 1000}s`);
    await soak(world, options, next.version);
  } catch (error) {
    log(`Deploy failed: ${error.message}`);
    if (!previous) {
      throw new DeployError(`${error.message}. No previous image is known, so nothing was undone.`);
    }
    if (!rollbackSafe) {
      throw new DeployError(
        `${error.message}. Not rolling back: the previous version cannot run on the new schema. Fix forward.`,
      );
    }
    log(`Rolling back to ${previous.version ?? previous.digest}`);
    try {
      await rollBack(world, options, { previous, before, next }, touched);
    } catch (rollbackError) {
      throw new DeployError(
        `${error.message}. ROLLBACK ALSO FAILED: ${rollbackError.message}. The image tag points at the previous version; act now.`,
      );
    }
    throw new DeployError(`${error.message}. Rolled back.`, { rolledBack: true });
  }

  await registry.markGood(next.digest);
  log(`Version ${next.version} is live`);
}
