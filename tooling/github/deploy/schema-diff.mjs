import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

import { analyseMigration } from "./schema-safety.mjs";

const run = promisify(execFile);
const SCHEMA = "packages/db/prisma/schema.prisma";

const schemaAt = async (revision) =>
  (await run("git", ["show", `${revision}:${SCHEMA}`], { maxBuffer: 16 * 1024 * 1024 })).stdout;

async function prismaVersion() {
  const { devDependencies } = JSON.parse(await readFile("packages/db/package.json", "utf8"));
  return devDependencies.prisma.replace(/[^0-9.]/g, "");
}

/** Would code from `from` keep working on the schema of `to`? */
export async function compareSchemas(from, to) {
  const [before, after] = await Promise.all([schemaAt(from), schemaAt(to)]);
  if (before === after) return { changed: false, safe: true, breaking: [] };

  const version = await prismaVersion();
  const dir = await mkdtemp(path.join(tmpdir(), "schema-"));
  try {
    const files = [path.join(dir, "from.prisma"), path.join(dir, "to.prisma")];
    await writeFile(files[0], before);
    await writeFile(files[1], after);
    // Even an offline diff needs a config file that names a datasource.
    await writeFile(
      path.join(dir, "prisma.config.mjs"),
      'export default { datasource: { url: "postgresql://unused/unused" } };\n',
    );
    const { stdout } = await run(
      "npx",
      [
        "--yes", `prisma@${version}`, "migrate", "diff",
        "--from-schema", files[0], "--to-schema", files[1], "--script",
      ],
      { cwd: dir, maxBuffer: 16 * 1024 * 1024 },
    );
    return analyseMigration(stdout);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
