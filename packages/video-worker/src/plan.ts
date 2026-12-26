export interface Source {
  /** Whole seconds. */
  duration: number;
  /** Bytes of the file. */
  size: number;
  /** As it is shown, after `rotation`. */
  width: number;
  height: number;
  videoCodec: string;
  /** "Main", "High 10". */
  profile: string | null;
  pixelFormat: string | null;
  /** Degrees, from phones that were held upright. */
  rotation: number;
  isInterlaced: boolean;
  /** `null` when the recording is silent. */
  audioCodec: string | null;
}

export interface Plan {
  video: "COPY" | "ENCODE";
  audio: "COPY" | "ENCODE" | "NONE";
  /** Of the result. */
  width: number;
  height: number;
  /** Why the picture cannot stay as it is. */
  because: string | null;
}

const LONG_SIDE = 1920;
const SHORT_SIDE = 1080;
const ENCODED_LONG_SIDE = 1280;
const ENCODED_SHORT_SIDE = 720;
/** A phone films with three times as much. Nobody can stream that on the way. */
const MAX_COPIED_BITRATE = 6_000_000;
/** What every phone and browser can decode. */
const PLAIN_PIXELS = new Set(["yuv420p", "yuvj420p"]);

const even = (value: number) =>
  Math.max(2, Math.floor(Math.round(value) / 2) * 2);

/** Fits into 720p, also upright, and is never larger than before. */
function encodedSize({ width, height }: Pick<Source, "width" | "height">) {
  const [long, short] = [Math.max(width, height), Math.min(width, height)];
  const scale = Math.min(
    1,
    ENCODED_LONG_SIDE / long,
    ENCODED_SHORT_SIDE / short,
  );
  return { width: even(width * scale), height: even(height * scale) };
}

function whyEncode(source: Source): string | null {
  const { width, height, videoCodec, profile, pixelFormat } = source;
  if (videoCodec !== "h264") return `the video is ${videoCodec}`;
  if (
    (pixelFormat && !PLAIN_PIXELS.has(pixelFormat)) ||
    /10|4:2:2|4:4:4/.test(profile ?? "")
  )
    return `its colours are ${pixelFormat ?? profile}`;
  // The container of HLS cannot say "turn it".
  if (source.rotation % 360 !== 0) return "it was filmed upright";
  if (source.isInterlaced) return "it is interlaced";
  if (
    Math.max(width, height) > LONG_SIDE ||
    Math.min(width, height) > SHORT_SIDE
  )
    return `it is ${width}x${height}`;
  if (bitrateOf(source) > MAX_COPIED_BITRATE)
    return `it needs ${(bitrateOf(source) / 1e6).toFixed(1)} Mbps`;
  return null;
}

export const bitrateOf = ({
  size,
  duration,
}: {
  size: number;
  duration: number;
}) => (duration > 0 ? Math.round((size * 8) / duration) : 0);

/** Most recordings only need another wrapping. That takes seconds, not hours. */
export function planFor(source: Source, because = whyEncode(source)): Plan {
  const { audioCodec, width, height } = source;
  return {
    video: because ? "ENCODE" : "COPY",
    audio:
      audioCodec === null ? "NONE" : audioCodec === "aac" ? "COPY" : "ENCODE",
    ...(because ? encodedSize(source) : { width, height }),
    because,
  };
}
