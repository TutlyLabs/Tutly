import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { convert } from "./convert.js";
import { probeSource } from "./ffmpeg.js";
import { bitrateOf, planFor } from "./plan.js";

/**
 * What one recording costs on this machine. Nothing is stored or uploaded.
 * node --import tsx dist/measure.js <file or address> [--encode]
 */
const [input, ...flags] = process.argv.slice(2);
if (!input) {
  console.error("usage: measure <file or address> [--encode]");
  process.exit(1);
}

const mb = (bytes: number) => `${(bytes / 1024 ** 2).toFixed(0)} MB`;
const mbps = (bits: number) => `${(bits / 1e6).toFixed(2)} Mbps`;
const outDir = await mkdtemp(path.join(tmpdir(), "measure-"));
try {
  const source = await probeSource(input);
  const { duration, size, width, height, videoCodec, audioCodec } = source;
  const minutes = duration / 60;
  console.log(
    `Recording  ${minutes.toFixed(1)} min, ${mb(size)}, ${width}x${height}, ${videoCodec} and ${audioCodec ?? "no sound"}, ${mbps(bitrateOf(source))}`,
  );
  const began = Date.now();
  const { plan, parts, cost } = await convert({
    input,
    outDir,
    source,
    plan: flags.includes("--encode")
      ? planFor(source, "you asked for it")
      : undefined,
  });
  const took = (Date.now() - began) / 1000;
  console.log(
    plan.because
      ? `Encoded    to ${plan.width}x${plan.height}, because ${plan.because}`
      : `Repackaged ${plan.audio === "ENCODE" ? "with new sound" : "as it is"}`,
  );
  console.log(
    `Took       ${took.toFixed(1)} s, ${cost.cpuSec.toFixed(1)} s of processor (${(cost.cpuSec / minutes).toFixed(2)} s for a minute of class), ${cost.memoryMb.toFixed(0)} MB of memory`,
  );
  console.log(
    `Result     ${mb(parts.size)} in ${parts.files.length - 1} parts, the longest ${parts.longest.toFixed(1)} s, ${mbps(bitrateOf({ size: parts.size, duration }))}`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message.split("\n")[0] : error);
  process.exitCode = 1;
} finally {
  await rm(outDir, { recursive: true, force: true });
}
