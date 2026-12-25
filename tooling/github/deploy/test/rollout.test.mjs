import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { deploy, DeployError } from "../rollout.mjs";

const OLD = { digest: "sha256:old", version: "old" };
const NEW = { digest: "sha256:new", version: "new" };

/**
 * A pretend server: replicas behind a round-robin proxy that pull the live tag
 * when redeployed. `behaviour` says how the new image acts.
 */
function createWorld({ replicas = 1, behaviour = {}, smokeError, triggerError } = {}) {
  let now = 0;
  let turn = 0;
  const events = [];
  const tags = { latest: OLD.digest, "known-good": OLD.digest };
  const servers = Array.from({ length: replicas }, () => ({ version: "old", since: 0 }));

  const healthOf = (server) => {
    if (server.version !== "new") return true;
    const age = now - server.since;
    if (behaviour.brokenAfter !== undefined && age >= behaviour.brokenAfter) return false;
    return !behaviour.broken;
  };

  const world = {
    clock: {
      now: () => now,
      sleep: async (ms) => {
        now += ms;
      },
    },
    log: () => undefined,
    registry: {
      promote: async (digest) => {
        tags.latest = digest;
        events.push(`promote ${digest}`);
      },
      markGood: async (digest) => {
        tags["known-good"] = digest;
        events.push(`good ${digest}`);
      },
    },
    triggers: servers.map((server, index) => async () => {
      events.push(`trigger ${index}`);
      if (triggerError && tags.latest === NEW.digest) throw new Error(triggerError);
      const version = tags.latest === NEW.digest ? "new" : "old";
      // The host keeps the running container when the new one never gets healthy.
      if (version === "new" && behaviour.neverHealthy) return;
      if (version === "old" && behaviour.rollbackFails) {
        server.version = "gone";
        return;
      }
      server.version = version;
      server.since = now;
    }),
    probe: async () => {
      const server = servers[turn++ % servers.length];
      const ok = server.version !== "gone" && healthOf(server);
      return { ok, reachable: ok, version: ok ? server.version : undefined };
    },
    smoke: async () => {
      events.push("smoke");
      if (smokeError) throw new Error(smokeError);
    },
  };
  return { world, events, tags, versions: () => servers.map((server) => server.version), time: () => now };
}

const plan = (overrides) => ({ next: NEW, previous: OLD, rollbackSafe: true, ...overrides });

const failure = async (promise) => {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof DeployError, String(error.stack));
    return error;
  }
  throw new Error("expected the deploy to fail");
};

describe("a healthy release", () => {
  it("goes live and only then becomes the known-good image", async () => {
    const { world, events, tags } = createWorld();
    await deploy(world, plan());
    assert.deepEqual(events, ["promote sha256:new", "trigger 0", "smoke", "good sha256:new"]);
    assert.deepEqual(tags, { latest: NEW.digest, "known-good": NEW.digest });
  });

  it("updates replicas one at a time", async () => {
    const { world, events, versions } = createWorld({ replicas: 3 });
    await deploy(world, plan());
    assert.deepEqual(events.slice(1, 4), ["trigger 0", "trigger 1", "trigger 2"]);
    assert.deepEqual(versions(), ["new", "new", "new"]);
  });
});

describe("a bad release rolls back", () => {
  const expectRolledBack = ({ tags, versions }, error) => {
    assert.equal(error.rolledBack, true);
    assert.deepEqual(tags, { latest: OLD.digest, "known-good": OLD.digest });
    assert.ok(versions().every((version) => version === "old"));
  };

  it("when the app stops answering, well before the deadline", async () => {
    const sim = createWorld({ behaviour: { broken: true } });
    expectRolledBack(sim, await failure(deploy(sim.world, plan())));
    assert.ok(sim.time() < 120_000, `took ${sim.time()}ms`);
  });

  it("when a smoke test fails although the app reports ready", async () => {
    const sim = createWorld({ smokeError: "sign-in is broken" });
    const error = await failure(deploy(sim.world, plan()));
    expectRolledBack(sim, error);
    assert.match(error.message, /sign-in is broken/);
  });

  it("when the app dies shortly after the update", async () => {
    const sim = createWorld({ behaviour: { brokenAfter: 40_000 } });
    expectRolledBack(sim, await failure(deploy(sim.world, plan())));
  });

  it("without a pointless redeploy when the host kept the old container", async () => {
    const sim = createWorld({ behaviour: { neverHealthy: true } });
    const error = await failure(deploy(sim.world, plan()));
    expectRolledBack(sim, error);
    assert.match(error.message, /still seeing old/);
    assert.equal(sim.events.filter((event) => event.startsWith("trigger")).length, 1);
  });

  it("without touching replicas that were never updated", async () => {
    const sim = createWorld({ replicas: 3, behaviour: { broken: true } });
    expectRolledBack(sim, await failure(deploy(sim.world, plan())));
    assert.deepEqual(new Set(sim.events.filter((e) => e.startsWith("trigger"))), new Set(["trigger 0"]));
  });

  it("restores the tag when the deploy cannot even be triggered", async () => {
    const sim = createWorld({ triggerError: "webhook answered 500" });
    expectRolledBack(sim, await failure(deploy(sim.world, plan())));
  });

  it("to an image that reports a placeholder instead of its revision", async () => {
    const before = { ok: true, reachable: true, version: "old" };
    const previous = { digest: OLD.digest, version: "revision-from-the-label" };
    for (const behaviour of [{ broken: true }, { neverHealthy: true }]) {
      const sim = createWorld({ behaviour });
      expectRolledBack(sim, await failure(deploy(sim.world, plan({ previous, before }))));
    }
  });

  it("to an image without a health check at all", async () => {
    const before = { ok: false, reachable: true };
    const previous = { digest: OLD.digest, version: "revision-from-the-label" };
    const sim = createWorld({ behaviour: { broken: true } });
    const probe = sim.world.probe;
    sim.world.probe = async () => {
      const sample = await probe();
      return sample.version === "old" ? before : sample;
    };
    expectRolledBack(sim, await failure(deploy(sim.world, plan({ previous, before }))));
  });

  it("when the previous image predates the version endpoint", async () => {
    const sim = createWorld({ behaviour: { broken: true } });
    const error = await failure(deploy(sim.world, plan({ previous: { digest: OLD.digest } })));
    expectRolledBack(sim, error);
  });
});

describe("when rolling back is not possible", () => {
  it("leaves the new version in place if the old one cannot run on the new schema", async () => {
    const sim = createWorld({ smokeError: "broken" });
    const error = await failure(deploy(sim.world, plan({ rollbackSafe: false })));
    assert.equal(error.rolledBack, false);
    assert.match(error.message, /Fix forward/);
    assert.equal(sim.tags.latest, NEW.digest);
    assert.equal(sim.tags["known-good"], OLD.digest);
  });

  it("says so when no previous image exists", async () => {
    const sim = createWorld({ smokeError: "broken" });
    const error = await failure(deploy(sim.world, plan({ previous: null })));
    assert.match(error.message, /No previous image/);
  });

  it("reports a failed rollback loudly", async () => {
    const sim = createWorld({ behaviour: { broken: true, rollbackFails: true } });
    const error = await failure(deploy(sim.world, plan()));
    assert.equal(error.rolledBack, false);
    assert.match(error.message, /ROLLBACK ALSO FAILED/);
    assert.equal(sim.tags.latest, OLD.digest);
  });
});
