import type { Cost, Parts } from "./ffmpeg.js";
import type { Plan, Source } from "./plan.js";
import { readParts, toHls } from "./ffmpeg.js";
import { logger } from "./logger.js";
import { bitrateOf, planFor } from "./plan.js";

/** Jumping has to load a whole part, so none may be longer. */
const MAX_PART_SEC = 60;

export interface Converted {
  plan: Plan;
  parts: Parts;
  cost: Cost;
}

/** Repackages when it can. Encodes once when that is refused or no use. */
export async function convert(
  {
    input,
    outDir,
    source,
    plan = planFor(source),
  }: { input: string; outDir: string; source: Source; plan?: Plan },
  onProgress?: (_fraction: number, _plan: Plan) => void,
): Promise<Converted> {
  const { duration } = source;
  const attempt = async (chosen: Plan): Promise<Converted> => {
    const cost = await toHls(
      { input, outDir, plan: chosen, duration },
      (done) => onProgress?.(done, chosen),
    );
    return { plan: chosen, parts: await readParts(outDir), cost };
  };
  if (plan.video === "ENCODE") return attempt(plan);

  let because: string;
  try {
    const copied = await attempt(plan);
    if (copied.parts.longest <= MAX_PART_SEC) return copied;
    because = `it can only be cut every ${Math.round(copied.parts.longest)} s`;
  } catch (error) {
    logger.warn({ err: error }, "repackaging failed, encoding instead");
    because = "it could not be repackaged";
  }
  return attempt(planFor(source, because));
}

/** One quality, still behind a master playlist: players and apps expect one. */
export function masterPlaylist({ plan, parts }: Converted, duration: number) {
  const name = `${Math.min(plan.width, plan.height)}p`;
  // Some parts need more than the average.
  const bandwidth = Math.ceil(bitrateOf({ size: parts.size, duration }) * 1.3);
  return [
    "#EXTM3U",
    "#EXT-X-VERSION:3",
    `#EXT-X-STREAM-INF:BANDWIDTH=${Math.max(bandwidth, 100_000)},RESOLUTION=${plan.width}x${plan.height},NAME="${name}"`,
    "video/index.m3u8",
    "",
  ].join("\n");
}
