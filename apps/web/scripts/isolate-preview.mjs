import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const STANDINS = '<script src="/preview/standins.js"></script>';

/** The bundler page runs without an origin and needs the stand-ins first. */
export function addStandins(html) {
  if (html.includes(STANDINS)) return html;
  const page = html.replace(/<head\b[^>]*>/i, (head) => `${head}${STANDINS}`);
  if (page === html) throw new Error("The bundler page has no <head>");
  return page;
}

export function isolatePreview(bundlerDir) {
  const file = join(bundlerDir, "index.html");
  writeFileSync(file, addStandins(readFileSync(file, "utf8")));
}

const script = fileURLToPath(import.meta.url);
if (process.argv[1] === script) {
  isolatePreview(join(dirname(script), "../public/sandpack"));
}
