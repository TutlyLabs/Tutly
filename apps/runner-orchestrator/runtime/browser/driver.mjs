#!/usr/bin/env node
/**
 * Talks to the runner in lines of JSON. It gets the work with its visible
 * tests, answers, and waits. Only when the runner has cut the network of this
 * container it sends the hidden tests, and gets a second answer.
 */
import { createInterface } from "node:readline";
import { chromium } from "playwright";

import { withControls } from "./controls.mjs";
import { openProject } from "./passes.mjs";

const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
const next = async () => JSON.parse((await lines.next()).value);
const say = (message) =>
  new Promise((resolve) => {
    process.stdout.write(`${JSON.stringify(message)}\n`, resolve);
  });

const { visible, hasHidden } = await next();
const browser = await chromium.launch({
  args: [
    "--disable-dev-shm-usage",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-software-rasterizer",
    "--js-flags=--max-old-space-size=200",
  ],
});
const run = await openProject({
  browser,
  runtimeDir: "/runtime",
  project: visible,
  hasNext: hasHidden,
});
await say({ visible: run.outcome });

if (hasHidden) {
  let controls;
  const outcome = await run.change(async () => {
    await say({ isReady: true });
    const { hidden } = await next();
    controls = withControls(hidden);
    return controls.project;
  });
  await say({ hidden: controls.check(outcome) });
}

await browser.close();
process.exit(0);
