import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const moduleUrl = new URL(
  "../../scripts/graceful-shutdown.mjs",
  import.meta.url,
).href;
const directories: string[] = [];

afterEach(() => {
  for (const dir of directories.splice(0)) rmSync(dir, { recursive: true });
});

const server = (drainMs: number, closeMs: number) => `
import http from "node:http";
import { getLifecycle, installGracefulShutdown } from ${JSON.stringify(moduleUrl)};

installGracefulShutdown({ drainMs: ${drainMs}, closeMs: ${closeMs}, pollMs: 5 });
getLifecycle().shutdownHooks.push(async () => console.log("flushed"));

const server = http.createServer((req, res) => {
  if (req.url === "/ready") {
    res.statusCode = getLifecycle().draining ? 503 : 200;
    return res.end();
  }
  setTimeout(() => res.end("done"), Number(req.url.slice(1)));
});
server.listen(0, () => {
  process.on("SIGTERM", () => server.close(() => process.exit(143)));
  setTimeout(() => console.log("port " + server.address().port), 50);
});
`;

async function start(drainMs: number, closeMs: number) {
  const dir = mkdtempSync(path.join(tmpdir(), "shutdown-"));
  directories.push(dir);
  const file = path.join(dir, "server.mjs");
  writeFileSync(file, server(drainMs, closeMs));

  const child = spawn(process.execPath, [file]);
  let output = "";
  const port = await new Promise<string>((resolve, reject) => {
    child.stderr.on("data", (chunk) => reject(new Error(String(chunk))));
    child.stdout.on("data", (chunk) => {
      output += String(chunk);
      const match = /port (\d+)/.exec(output);
      if (match?.[1]) resolve(match[1]);
    });
  });
  const exited = new Promise<number | null>((resolve) =>
    child.on("exit", (code) => resolve(code)),
  );
  return {
    child,
    exited,
    output: () => output,
    get: (route: string) => fetch(`http://127.0.0.1:${port}/${route}`),
  };
}

describe("graceful shutdown", () => {
  it("turns not-ready but keeps serving, finishes open requests, flushes, then exits", async () => {
    const app = await start(300, 5_000);
    expect((await app.get("ready")).status).toBe(200);

    const inFlight = app.get("500");
    app.child.kill("SIGTERM");
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect((await app.get("ready")).status).toBe(503);
    expect(await (await app.get("0")).text()).toBe("done");
    expect(await (await inFlight).text()).toBe("done");
    expect(await app.exited).toBe(143);
    expect(app.output()).toContain("flushed");
  });

  it("gives up on a request that never finishes", async () => {
    const app = await start(50, 200);
    const stuck = app.get("60000").catch(() => "cut");
    await new Promise((resolve) => setTimeout(resolve, 50));

    app.child.kill("SIGTERM");
    expect(await app.exited).toBe(1);
    expect(await stuck).toBe("cut");
  });
});
