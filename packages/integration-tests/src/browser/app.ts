import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import type { Browser, BrowserContext, Page } from "playwright-core";
import { chromium } from "playwright-core";

const require = createRequire(import.meta.url);

const PORT = 3150;
const WEB = path.resolve(import.meta.dirname, "../../../../apps/web");
const ARTIFACTS = "browser-artifacts";

export const APP_URL = `http://localhost:${PORT}`;

const responds = (url: string) =>
  new Promise<boolean>((resolve) => {
    http
      .get(url, (response) => {
        response.resume();
        resolve(response.statusCode === 200);
      })
      .on("error", () => resolve(false));
  });

/** Serves the built web app against this worker's database. */
export async function startApp() {
  if (await responds(`${APP_URL}/sign-in`)) {
    throw new Error(`Port ${PORT} is already in use`);
  }
  const { DATABASE_URL, PATH, HOME } = process.env;
  const server = spawn(
    process.execPath,
    [require.resolve("next/dist/bin/next"), "start", "--port", String(PORT)],
    {
      cwd: WEB,
      env: {
        PATH,
        HOME,
        DATABASE_URL,
        NODE_ENV: "production",
        BETTER_AUTH_URL: APP_URL,
        BETTER_AUTH_SECRET: "browser-tests-only-secret-value",
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  );
  let output = "";
  server.stdout.on("data", (chunk) => (output += String(chunk)));
  server.stderr.on("data", (chunk) => (output += String(chunk)));

  const deadline = Date.now() + 60_000;
  while (!(await responds(`${APP_URL}/sign-in`))) {
    if (server.exitCode !== null || Date.now() > deadline) {
      server.kill();
      throw new Error(`The web app did not start:\n${output}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return {
    output: () => output,
    stop: () =>
      new Promise<void>((resolve) => {
        server.once("exit", () => resolve());
        server.kill();
      }),
  };
}

export const launchBrowser = () =>
  chromium.launch({ channel: "chrome", headless: true });

let visitors = 0;

/** Runs a scenario in a clean browser profile and records it when it fails. */
export async function visit(
  browser: Browser,
  name: string,
  scenario: (page: Page) => Promise<void>,
) {
  const context = await browser.newContext({
    baseURL: APP_URL,
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
    // Where people use the app; the server runs in UTC.
    timezoneId: "Asia/Kolkata",
    extraHTTPHeaders: { "x-real-ip": `10.0.0.${++visitors}` },
  });
  context.setDefaultTimeout(20_000);
  // Nothing outside the app may decide whether a test passes.
  await context.route(
    (url) => url.origin !== APP_URL,
    (route) => route.abort(),
  );
  await context.tracing.start({ screenshots: true, snapshots: true });
  const page = await context.newPage();
  try {
    await scenario(page);
  } catch (error) {
    await record(context, page, name);
    throw error;
  } finally {
    await context.close();
  }
}

async function record(context: BrowserContext, page: Page, name: string) {
  await mkdir(ARTIFACTS, { recursive: true });
  const file = path.join(ARTIFACTS, name);
  await page.screenshot({ path: `${file}.png` });
  await context.tracing.stop({ path: `${file}.zip` });
  console.log(`${page.url()}\n${await page.locator("body").ariaSnapshot()}`);
}
