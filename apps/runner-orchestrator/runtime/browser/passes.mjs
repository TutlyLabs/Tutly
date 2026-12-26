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

const IN_PAGE_TIMEOUT_MS = 45_000;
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

const MAX_BYTES = 60 * 1024 * 1024;
const MAX_FILES = 500;
/** A download that is not there by then has no end. */
const DOWNLOAD_MS = 5_000;

/** Everything a page loads from elsewhere, to have it without a network. */
function collectDownloads(context, isOwn, origin) {
  const answers = new Map();
  const asked = new Set();
  const pending = new Set();
  let bytes = 0;

  const keep = (urls, { status, headers, body }) => {
    bytes += body.length;
    if (bytes > MAX_BYTES) return;
    const { "content-encoding": _encoding, ...rest } = headers;
    const answer = { status, headers: rest, body };
    // The first one stays: a page may ask again and get something else.
    for (const url of urls) if (!answers.has(url)) answers.set(url, answer);
  };
  async function read(response) {
    // A request that was stopped halfway also has a body, an empty one.
    if (await response.finished()) return;
    const body = await response.body();
    const urls = [];
    // Every address that led here gives the same answer.
    for (let at = response.request(); at; at = at.redirectedFrom()) {
      urls.push(at.url());
    }
    keep(urls, {
      status: response.status(),
      headers: response.headers(),
      body,
    });
  }
  context.on("request", (request) => {
    const url = request.url();
    if (request.method() !== "GET" || !url.startsWith("http") || isOwn(url))
      return;
    if (asked.size < MAX_FILES) asked.add(url);
  });
  context.on("response", (response) => {
    if (!asked.has(response.url())) return;
    const download = read(response)
      .catch(() => undefined)
      .finally(() => pending.delete(download));
    pending.add(download);
  });

  return {
    /** The browser may not have given everything, so the rest is asked again. */
    async complete() {
      await Promise.race([
        Promise.all(pending),
        new Promise((resolve) => setTimeout(resolve, 500)),
      ]);
      const missing = [...asked].filter((url) => !answers.has(url));
      await Promise.all(
        missing.map(async (url) => {
          try {
            const response = await context.request.get(url, {
              headers: { origin },
              timeout: DOWNLOAD_MS,
            });
            keep([url], {
              status: response.status(),
              headers: response.headers(),
              body: await response.body(),
            });
          } catch {
            // Then the second run does not have it either.
          }
        }),
      );
    },

    /** From now on the page only gets what was collected. */
    replay: () =>
      context.route(
        (url) => !isOwn(url.href),
        (route) => {
          const answer = answers.get(route.request().url());
          return answer && route.request().method() === "GET"
            ? route.fulfill(answer)
            : route.abort("internetdisconnected");
        },
      ),
  };
}

/**
 * Opens a project and runs its tests. Then `change` runs others without a
 * network. What was loaded before is still there for them.
 */
export async function openProject({
  browser,
  runtimeDir,
  project,
  hasNext = false,
}) {
  const server = await startServer(runtimeDir);
  const own = [server.page, server.bundler].map((url) => new URL(url).origin);
  const isOwn = (url) => own.includes(new URL(url).origin);
  const context = await browser.newContext();
  const key = randomUUID();
  await context.addInitScript(guard, {
    key,
    bundlerUrl: server.bundler,
    tools: TOOLS,
  });
  const downloads = hasNext
    ? collectDownloads(context, isOwn, new URL(server.bundler).origin)
    : null;

  /** In a tab of its own, so that its memory is free again afterwards. */
  async function runTests(next) {
    const page = await context.newPage();
    const consoleLog = [];
    const pageErrors = [];
    const note = (line) => {
      if (consoleLog.length < 100) consoleLog.push(line);
    };
    page.on("console", (message) =>
      note(`[${message.type()}] ${message.text()}`),
    );
    page.on("requestfailed", (request) =>
      note(`[req-failed] ${request.url()}`),
    );
    page.on("dialog", (dialog) => dialog.dismiss().catch(() => undefined));
    /** The project itself is not complete, so nothing will ever start. */
    const incomplete = new Promise((resolve) => {
      page.on("pageerror", (error) => {
        pageErrors.push(String(error));
        if (String(error).includes("[sandpack-client]")) {
          resolve({ bootError: String(error) });
        }
      });
    });

    try {
      await page.goto(server.page, { timeout: 30_000 });
      await page.waitForFunction(() => window.runTests, null, {
        timeout: 10_000,
      });
      const tests = page.evaluate((input) => window.runTests(input), {
        project: next,
        bundlerUrl: server.bundler,
        key,
        timeoutMs: IN_PAGE_TIMEOUT_MS,
      });
      tests.catch(() => undefined);
      const outcome = await Promise.race([tests, incomplete]);
      return { ok: true, ...outcome, consoleLog, pageErrors };
    } catch (error) {
      const phase = await page
        .evaluate(() => window.__phase)
        .catch(() => "(page is gone)");
      return { ok: false, error: String(error), phase, consoleLog, pageErrors };
    } finally {
      await page.close();
    }
  }

  const outcome = await runTests(project);

  return {
    outcome,

    /** `isolate` cuts the network, and only then hands over the next project. */
    async change(isolate) {
      await downloads.complete();
      const page = await context.newPage();
      const devtools = await context.newCDPSession(page);
      await devtools.send("Storage.clearDataForOrigin", {
        origin: new URL(server.bundler).origin,
        storageTypes: "all",
      });
      await page.close();
      await downloads.replay();
      return runTests(await isolate());
    },

    async close() {
      await context.close();
      await server.close();
    },
  };
}
