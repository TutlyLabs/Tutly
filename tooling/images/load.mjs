// Sends steady traffic until stdin closes, then prints what happened as JSON.
const [baseUrl, concurrency = "12"] = process.argv.slice(2);
const input = encodeURIComponent(JSON.stringify({ json: { username: "nobody" } }));
const paths = ["/api/health/live", "/sign-in", `/api/trpc/users.getPublicProfile?input=${input}`];

const result = { ok: 0, failed: 0, failures: {}, versions: {} };
const latencies = [];
let running = true;

async function client(sticky) {
  let cookie;
  for (let i = 0; running; i++) {
    const path = paths[i % paths.length];
    const startedAt = performance.now();
    try {
      const response = await fetch(baseUrl + path, {
        headers: cookie ? { cookie } : {},
        signal: AbortSignal.timeout(10_000),
      });
      const body = await response.text();
      if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
      if (sticky) cookie = response.headers.get("set-cookie")?.split(";")[0] ?? cookie;
      if (path.endsWith("/live")) {
        const { version } = JSON.parse(body);
        result.versions[version] = (result.versions[version] ?? 0) + 1;
      }
      result.ok += 1;
      latencies.push(performance.now() - startedAt);
    } catch (error) {
      const reason = `${error.cause?.code ?? error.message} ${path.split("?")[0]}`;
      result.failed += 1;
      result.failures[reason] = (result.failures[reason] ?? 0) + 1;
    }
  }
}

const startedAt = performance.now();
process.stdin.resume().on("end", () => (running = false));
await Promise.all(Array.from({ length: Number(concurrency) }, (_, i) => client(i % 2 === 0)));

latencies.sort((a, b) => a - b);
result.perSecond = Math.round(result.ok / ((performance.now() - startedAt) / 1000));
result.p95Ms = Math.round(latencies[Math.floor(latencies.length * 0.95)] ?? 0);
console.log(JSON.stringify(result));
