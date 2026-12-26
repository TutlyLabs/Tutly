import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import express from "express";

import { guard } from "./guard.mjs";

/** What the bundler gives to test files, and to nothing else. */
const TOOLS = [
  "test",
  "it",
  "expect",
  "jest",
  "describe",
  "beforeAll",
  "beforeEach",
  "afterAll",
  "afterEach",
];

const TEST_FILE = /\.(test|spec)\.[tj]sx?$|\/setupTests\.[tj]sx?$/;

const IN_PAGE_TIMEOUT_MS = 45_000;
const KEPT_BYTES = 60 * 1024 * 1024;

/** Serves the bundler and the page around it, nothing of the work itself. */
async function startServer(runtimeDir) {
  const [page, client] = await Promise.all([
    readFile(new URL("./index.html", import.meta.url), "utf8"),
    readFile(`${runtimeDir}/sandpack-client.bundle.mjs`, "utf8"),
  ]);
  const app = express();
  app.use("/sandpack", express.static(`${runtimeDir}/sandpack`));
  app.get("/sandpack-client.mjs", (_req, res) => res.type("js").send(client));
  app.get("/index.html", (_req, res) => res.type("html").send(page));
  const server = await new Promise((resolve, reject) => {
    const s = app.listen(0, "127.0.0.1", (err) =>
      err ? reject(err) : resolve(s),
    );
  });
  const { port } = server.address();
  return {
    // Two names for one server are two origins for the browser.
    page: `http://127.0.0.1:${port}/index.html`,
    bundler: `http://localhost:${port}/sandpack/`,
    close: () =>
      new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      }),
  };
}

export async function createPasses({ browser, runtimeDir }) {
  const server = await startServer(runtimeDir);
  const isOwn = (url) =>
    url.startsWith(new URL(server.page).origin) ||
    url.startsWith(new URL(server.bundler).origin);
  /** Packages of the first pass, for the second one without a network. */
  const loaded = new Map();
  let keptBytes = 0;

  async function keep(response) {
    const request = response.request();
    if (isOwn(response.url()) || request.method() !== "GET") return;
    const body = await response.body().catch(() => null);
    if (!body || keptBytes + body.length > KEPT_BYTES) return;
    keptBytes += body.length;
    const { "content-encoding": _encoding, ...headers } = response.headers();
    const answer = { status: response.status(), headers, body };
    // Every address that led here gives the same answer.
    for (let from = request; from; from = from.redirectedFrom()) {
      loaded.set(from.url(), answer);
    }
  }

  async function run(manifest, { isOffline = false } = {}) {
    const context = await browser.newContext({
      serviceWorkers: isOffline ? "block" : "allow",
    });
    const log = [];
    const note = (line) => {
      if (log.length < 100) log.push(line);
    };
    try {
      const key = randomUUID();
      const ownFiles = Object.keys(manifest.files ?? {});
      await context.addInitScript(guard, {
        key,
        bundlerUrl: server.bundler,
        tools: TOOLS,
        testFiles: ownFiles.filter((path) => TEST_FILE.test(path)),
        ownFiles,
      });
      const pending = [];
      if (isOffline) {
        await context.route(
          (url) => !isOwn(url.href),
          (route) => {
            const known = loaded.get(route.request().url());
            return known && route.request().method() === "GET"
              ? route.fulfill(known)
              : route.abort("internetdisconnected");
          },
        );
        await context.routeWebSocket(/.*/, (socket) => socket.close());
      } else {
        context.on("response", (response) => pending.push(keep(response)));
      }

      const page = await context.newPage();
      page.on("console", (message) =>
        note(`[${message.type()}] ${message.text()}`),
      );
      page.on("requestfailed", (request) =>
        note(`[req-failed] ${request.url()}`),
      );
      const pageErrors = [];
      /** The project itself is not complete, so nothing will ever start. */
      const incomplete = new Promise((resolve) => {
        page.on("pageerror", (error) => {
          pageErrors.push(String(error));
          if (String(error).includes("[sandpack-client]")) {
            resolve({ bootError: String(error) });
          }
        });
      });
      page.on("dialog", (dialog) => dialog.dismiss().catch(() => undefined));
      try {
        await page.goto(server.page, { timeout: 30_000 });
        await page.waitForFunction(() => window.runTests, null, {
          timeout: 10_000,
        });
        const tests = page.evaluate((input) => window.runTests(input), {
          manifest,
          bundlerUrl: server.bundler,
          key,
          timeoutMs: IN_PAGE_TIMEOUT_MS,
        });
        tests.catch(() => undefined);
        const outcome = await Promise.race([tests, incomplete]);
        await Promise.all(pending);
        return { ok: true, ...outcome, consoleLog: log, pageErrors };
      } catch (error) {
        const phase = await page
          .evaluate(() => window.__phase)
          .catch(() => "(page is gone)");
        const message = String(error);
        return {
          ok: false,
          error: message,
          phase,
          consoleLog: log,
          pageErrors,
        };
      }
    } finally {
      await context.close();
    }
  }

  return { run, close: server.close };
}
