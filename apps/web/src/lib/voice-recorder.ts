import { isNative } from "@/lib/native";
import { toPeaks } from "@/lib/note-files";

export interface Voice {
  file: File;
  seconds: number;
  peaks: string;
}

/** The first one plays on every phone and computer. */
const TYPES = [
  "audio/mp4;codecs=mp4a.40.2",
  "audio/webm;codecs=opus",
  "audio/mp4",
];
const BITS_PER_SECOND = 48_000;
const TICK_MS = 100;
export const MAX_SECONDS = 10 * 60;
/** Shorter than that somebody only touched it. */
const MIN_SECONDS = 0.5;

/** The installed app has no permission for the microphone yet. */
export const canRecord = () =>
  !isNative() &&
  typeof MediaRecorder !== "undefined" &&
  !!navigator.mediaDevices?.getUserMedia &&
  TYPES.some((type) => MediaRecorder.isTypeSupported(type));

const nameOf = (now: Date, type: string) => {
  const day = now.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
  });
  const time = now.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const end = type.includes("mp4") ? "m4a" : "webm";
  return `Voice note, ${day} ${time.replace(":", ".")}.${end}`;
};

/** Asks for the microphone and records until it is told to stop. */
export async function startVoice({
  onLevel,
  onEnd,
}: {
  /** Ten times a second, `level` from 0 to 1. */
  onLevel: (seconds: number, level: number) => void;
  /** `null` when it was thrown away or nothing was said. */
  onEnd: (voice: Voice | null) => void;
}) {
  // Made in the tap itself, a phone keeps it silent otherwise.
  const sound = new AudioContext();
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (error) {
    void sound.close();
    throw error;
  }
  const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type));
  const recorder = new MediaRecorder(stream, {
    mimeType,
    audioBitsPerSecond: BITS_PER_SECOND,
  });
  const meter = sound.createAnalyser();
  sound.createMediaStreamSource(stream).connect(meter);
  const wave = new Float32Array(meter.fftSize);
  const levels: number[] = [];
  const parts: Blob[] = [];
  const startedAt = Date.now();
  const seconds = () => (Date.now() - startedAt) / 1000;
  let isKept = true;

  const stop = (keep: boolean) => {
    if (recorder.state === "inactive") return;
    isKept = keep;
    recorder.stop();
  };
  const timer = setInterval(() => {
    meter.getFloatTimeDomainData(wave);
    const power = wave.reduce((sum, one) => sum + one * one, 0) / wave.length;
    const level = Math.min(1, Math.sqrt(power) * 4);
    levels.push(level);
    onLevel(seconds(), level);
    if (seconds() >= MAX_SECONDS) stop(true);
  }, TICK_MS);

  recorder.ondataavailable = ({ data }) => parts.push(data);
  recorder.onstop = () => {
    const length = seconds();
    clearInterval(timer);
    stream.getTracks().forEach((track) => track.stop());
    void sound.close();
    const type = (recorder.mimeType || mimeType || "audio/webm").split(";")[0]!;
    const file = new File(parts, nameOf(new Date(startedAt), type), { type });
    const isSomething = isKept && length >= MIN_SECONDS && file.size > 0;
    onEnd(
      isSomething
        ? { file, seconds: Math.round(length), peaks: toPeaks(levels) }
        : null,
    );
  };
  recorder.start();
  return { finish: () => stop(true), discard: () => stop(false) };
}

export type Recording = Awaited<ReturnType<typeof startVoice>>;

/** Why there is no recording, in words for the person. */
export const microphoneWords = (error: unknown) =>
  error instanceof DOMException && error.name === "NotAllowedError"
    ? "Tutly may not use the microphone. Allow it in the settings of your browser."
    : "No microphone was found.";
