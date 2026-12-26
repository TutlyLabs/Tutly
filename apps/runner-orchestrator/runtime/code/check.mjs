/** Says what is wrong with JavaScript files before any of them runs. */
import { readFileSync } from "node:fs";
import { Script } from "node:vm";

for (const name of process.argv.slice(2)) {
  try {
    new Script(`(function (){${readFileSync(name, "utf8")}\n})`, {
      filename: name,
    });
  } catch (error) {
    const line = /:(\d+)/.exec(error.stack.split("\n")[0])?.[1] ?? 1;
    console.error(`${name}:${line}: error: ${error.name}: ${error.message}`);
    process.exitCode = 1;
  }
}
