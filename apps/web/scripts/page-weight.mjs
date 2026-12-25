// Prints what each main page downloads on a first visit, from the last build.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const PAGES = [
  "sign-in",
  "dashboard",
  "courses",
  "courses/detail",
  "courses/class",
  "assignments",
  "assignments/detail",
  "playgrounds",
  "playgrounds/html-css-js",
  "playgrounds/sandbox",
  "community",
  "leaderboard",
  "notifications",
  "certificate",
  "tutor/attendance",
  "tutor/manage-users",
  "tutor/report/detail",
  "tutor/statistics",
];

const build = path.resolve(process.argv[2] ?? ".next");
const sizes = new Map();

function gzippedSize(file) {
  if (!sizes.has(file)) {
    const full = path.join(build, file);
    sizes.set(file, existsSync(full) ? gzipSync(readFileSync(full)).length : 0);
  }
  return sizes.get(file);
}

const rows = {};
for (const page of PAGES) {
  const file = path.join(build, "server/app", `${page}.html`);
  if (!existsSync(file)) continue;
  // Every browser we support skips the noModule polyfills.
  const html = readFileSync(file, "utf8").replace(
    /<script[^>]*noModule[^>]*>/gi,
    "",
  );
  const files = [
    ...new Set(html.match(/static\/(?:chunks|css|media)\/[^"'\\\s?]+/g)),
  ].map(decodeURIComponent);
  const kilobytes = (extension) =>
    Math.round(
      files
        .filter((name) => name.endsWith(extension))
        .reduce((sum, name) => sum + gzippedSize(name), 0) / 1024,
    );
  rows[`/${page}`] = {
    "JS (KB)": kilobytes(".js"),
    "CSS (KB)": kilobytes(".css"),
    "Fonts (KB)": kilobytes(".woff2"),
    files: files.length,
  };
}

if (Object.keys(rows).length > 0) console.table(rows);
else console.log(`No build in ${build}`);
