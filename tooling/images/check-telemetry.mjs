import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const { PROMETHEUS, TEMPO } = process.env;
const ops = new URL("../../ops/observability/", import.meta.url);

async function json(url) {
  const response = await fetch(url);
  const body = await response.text();
  if (!response.ok) throw new Error(`${response.status} ${url}\n${body}`);
  return JSON.parse(body);
}

async function query(expr) {
  const url = `${PROMETHEUS}/api/v1/query?query=${encodeURIComponent(expr)}`;
  return (await json(url)).data.result;
}

async function until(what, attempt) {
  for (let i = 0; i < 30; i++) {
    const value = await attempt().catch(() => undefined);
    if (value) return value;
    await sleep(2_000);
  }
  throw new Error(`gave up waiting for ${what}`);
}

const p95 = `histogram_quantile(0.95, sum by (procedure, le) (rate(trpc_server_duration_seconds_bucket{job="tutly-web"}[1m])))`;
await until("a p95 per procedure", async () => {
  const rows = await query(p95);
  return rows.length >= 2 && rows.every((row) => Number(row.value[1]) > 0);
});
for (const row of await query(p95)) {
  console.log(`p95 ${row.metric.procedure}: ${row.value[1]}s`);
}

// Panels that stay empty until something breaks.
const mayBeEmpty = new Set([
  "Server errors by procedure",
  "Jobs waiting and running",
  "Job time, p95",
  "Jobs by outcome",
]);
const dashboard = JSON.parse(readFileSync(new URL("dashboard.json", ops), "utf8"));
for (const panel of dashboard.panels) {
  for (const { expr } of panel.targets) {
    const rows = await query(
      expr
        .replaceAll("$service", "tutly-web")
        .replaceAll("$__rate_interval", "1m")
        .replaceAll("$__range", "5m"),
    );
    if (rows.length === 0 && !mayBeEmpty.has(panel.title)) {
      throw new Error(`panel "${panel.title}" has no data for: ${expr}`);
    }
  }
  console.log(`panel ok: ${panel.title}`);
}

const trace = await until("a trace of the procedure", async () => {
  const q = `{ resource.service.name = "tutly-web" && name = "trpc users.getPublicProfile" }`;
  const { traces } = await json(`${TEMPO}/api/search?q=${encodeURIComponent(q)}`);
  return traces?.[0] && json(`${TEMPO}/api/traces/${traces[0].traceID}`);
});
const text = JSON.stringify(trace);
const names = [...new Set([...text.matchAll(/"name":"([^"]+)"/g)].map((m) => m[1]))];
console.log("spans:", names.join(", "));

for (const expected of ["GET /api/trpc/[trpc]", "trpc users.getPublicProfile", "prisma:client:operation"]) {
  if (!names.includes(expected)) throw new Error(`missing span: ${expected}`);
}
for (const leak of ["leak-canary", "SELECT", "http.target"]) {
  if (text.includes(leak)) throw new Error(`trace contains ${leak}`);
}
console.log("no request data in the trace");
