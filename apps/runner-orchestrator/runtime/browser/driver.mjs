#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

import { createPasses } from "./passes.mjs";

const WORK_DIR = "/work";

const browser = await chromium.launch({
  args: [
    "--disable-dev-shm-usage",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-software-rasterizer",
    "--js-flags=--max-old-space-size=200",
  ],
});
const passes = await createPasses({ browser, runtimeDir: "/runtime" });

const manifest = JSON.parse(
  await readFile(`${WORK_DIR}/manifest.json`, "utf-8"),
);
const outcome = await passes.run(manifest);
await writeFile(
  `${WORK_DIR}/results.json`,
  JSON.stringify(outcome, null, 2),
  "utf-8",
);

await browser.close();
await passes.close();
process.exit(0);
