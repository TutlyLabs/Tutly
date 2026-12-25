import { execFile } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

const run = promisify(execFile);

export const clock = { now: () => Date.now(), sleep };

async function docker(...args) {
  const { stdout } = await run("docker", args, { maxBuffer: 32 * 1024 * 1024 });
  return stdout.trim();
}

const NOT_FOUND = /not found|manifest unknown/i;

export function createRegistry({ image, liveTag, goodTag }) {
  const point = (tag, digest) =>
    docker("buildx", "imagetools", "create", "--tag", `${image}:${tag}`, `${image}@${digest}`);

  return {
    /** { digest, version } for a tag, or null when the tag does not exist. */
    async resolve(tag) {
      let inspected;
      try {
        // Asking for one field prints a report instead, so take the whole JSON.
        inspected = JSON.parse(
          await docker("buildx", "imagetools", "inspect", `${image}:${tag}`, "--format", "{{json .}}"),
        );
      } catch (error) {
        if (NOT_FOUND.test(String(error.stderr))) return null;
        throw error;
      }
      const digest = inspected.manifest?.digest;
      if (!/^sha256:[0-9a-f]{64}$/.test(digest ?? "")) {
        throw new Error(`could not read the digest of ${tag}`);
      }
      // One config, or one per platform.
      const configs = inspected.image ?? {};
      const { config } = configs.config ? configs : (Object.values(configs)[0] ?? {});
      return { digest, version: config?.Labels?.["org.opencontainers.image.revision"] };
    },
    promote: (digest) => point(liveTag, digest),
    markGood: (digest) => point(goodTag, digest),
  };
}

export function createTrigger(webhook, token) {
  return async () => {
    for (let attempt = 1; ; attempt++) {
      try {
        const response = await fetch(webhook, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(60_000),
        });
        if (response.ok) return;
        throw new Error(`deploy webhook answered ${response.status}`);
      } catch (error) {
        // The URL is a secret, so report only the reason.
        if (attempt === 5) throw new Error(`could not trigger the deploy: ${error.message}`);
        await sleep(attempt * 5_000);
      }
    }
  };
}

const probeHeaders = (token) => (token ? { "x-deploy-probe": token } : {});

export function createProbe({ baseUrl, probeToken }) {
  return async () => {
    try {
      const response = await fetch(new URL("/api/health/ready", baseUrl), {
        headers: probeHeaders(probeToken),
        redirect: "manual",
        signal: AbortSignal.timeout(8_000),
      });
      const body = await response.json().catch(() => null);
      return {
        ok: response.status === 200 && body?.status === "ok",
        // An error page from the proxy or CDN is not the app answering.
        reachable: Boolean(body?.status) || response.status === 404,
        httpStatus: response.status,
        version: body?.version,
      };
    } catch {
      return { ok: false, reachable: false };
    }
  };
}

const trpcInput = (value) => encodeURIComponent(JSON.stringify({ json: value }));

export const SMOKE_TESTS = [
  { name: "sign-in page renders", path: "/sign-in", status: 200, includes: "</html>" },
  { name: "auth answers", path: "/api/auth/get-session", status: 200 },
  {
    name: "API reaches the database",
    path: `/api/trpc/users.getPublicProfile?input=${trpcInput({ username: "deploy-smoke-test" })}`,
    status: 200,
    includes: '"result"',
  },
  { name: "API rejects anonymous calls", path: "/api/trpc/courses.getAllCourses", status: 401 },
];

export function createSmoke({ baseUrl, probeToken, log, tests = SMOKE_TESTS, retryMs = 2_000 }) {
  const check = async ({ path, status, includes }) => {
    const response = await fetch(new URL(path, baseUrl), {
      headers: probeHeaders(probeToken),
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
    });
    const body = await response.text();
    if (response.status !== status) throw new Error(`expected ${status}, got ${response.status}`);
    if (includes && !body.includes(includes)) throw new Error(`response lacks ${includes}`);
  };

  return async () => {
    for (const test of tests) {
      try {
        await check(test).catch(async () => {
          await sleep(retryMs);
          await check(test);
        });
      } catch (error) {
        throw new Error(`smoke test failed, ${test.name}: ${error.message}`);
      }
      log(`  passed: ${test.name}`);
    }
  };
}
