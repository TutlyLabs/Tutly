import type { SoundName } from "./sounds";
import { SOUND_RATE } from "./sounds";

/*
 * One tab makes the sound, however many are open: the one that holds the lock.
 * The end is planned on the clock of the sound card, because a tab in the
 * background is only woken once a minute.
 */

const FADE_SEC = 0.6;
const PREVIEW_MS = 5_000;
const LOCK = "tutly:sound";

let context: AudioContext | null = null;
let isLeader = false;

interface Loop {
  name: SoundName;
  gain: GainNode;
  stop: () => void;
}
let loop: Loop | null = null;
interface Wanted {
  name: SoundName;
  volume: number;
  /** When it began for everybody in a room, so all hear the same second. */
  since?: number;
}
let wanted: Wanted | null = null;

let endsAt: number | null = null;
let chime: OscillatorNode[] = [];

const buffers = new Map<SoundName, Promise<AudioBuffer>>();

const samplesOf = (name: SoundName) =>
  new Promise<Float32Array<ArrayBuffer>>((resolve, reject) => {
    const worker = new Worker(new URL("./sound.worker.ts", import.meta.url));
    worker.onmessage = ({ data }: MessageEvent<Float32Array<ArrayBuffer>>) => {
      resolve(data);
      worker.terminate();
    };
    worker.onerror = (event) => reject(new Error(event.message));
    worker.postMessage(name);
  });

/** Made when it is wanted, and only once. */
function bufferOf(audio: AudioContext, name: SoundName) {
  const known = buffers.get(name);
  if (known) return known;
  const made = samplesOf(name).then((samples) => {
    const buffer = audio.createBuffer(1, samples.length, SOUND_RATE);
    buffer.copyToChannel(samples, 0);
    return buffer;
  });
  buffers.set(name, made);
  return made;
}

const fade = ({ gain }: GainNode, audio: AudioContext, to: number) => {
  gain.cancelScheduledValues(audio.currentTime);
  gain.setTargetAtTime(to, audio.currentTime, FADE_SEC / 3);
};

function stopLoop() {
  if (!loop || !context) return;
  const { gain, stop } = loop;
  loop = null;
  fade(gain, context, 0);
  setTimeout(stop, FADE_SEC * 2_000);
}

async function startLoop(audio: AudioContext, name: SoundName) {
  const buffer = await bufferOf(audio, name).catch(() => null);
  if (!buffer || wanted?.name !== name || loop?.name === name) return;
  stopLoop();
  const gain = audio.createGain();
  gain.gain.value = 0;
  gain.connect(audio.destination);
  const { since } = wanted;
  const played = since ? Math.max(0, (Date.now() - since) / 1000) : 0;
  // The same loop twice, half a round apart, makes it wide.
  const sources = [-0.7, 0.7].map((side, index) => {
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const place = audio.createStereoPanner();
    place.pan.value = side;
    source.connect(place).connect(gain);
    source.start(0, (played + (index * buffer.duration) / 2) % buffer.duration);
    return source;
  });
  loop = {
    name,
    gain,
    stop: () => {
      sources.forEach((source) => source.stop());
      gain.disconnect();
    },
  };
  fade(gain, audio, wanted.volume);
}

/** Two soft tones. */
function planChime(audio: AudioContext) {
  chime.forEach((tone) => tone.stop());
  chime = [];
  const inSec = endsAt === null ? 0 : (endsAt - Date.now()) / 1000;
  if (inSec <= 0) return;
  chime = [587.33, 880].map((pitch, index) => {
    const at = audio.currentTime + inSec + index * 0.22;
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    tone.frequency.value = pitch;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.14, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.8);
    tone.connect(gain).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 1.9);
    return tone;
  });
}

function follow() {
  if (!context || context.state !== "running" || !isLeader) return;
  planChime(context);
  if (!wanted) stopLoop();
  else if (loop?.name === wanted.name) fade(loop.gain, context, wanted.volume);
  else void startLoop(context, wanted.name);
}

function lead() {
  const take = () => {
    isLeader = true;
    follow();
  };
  if (!("locks" in navigator)) return take();
  void navigator.locks.request(LOCK, () => {
    take();
    // Kept until the tab is closed.
    return new Promise<void>(() => undefined);
  });
}

let hasAsked = false;
let preview: ReturnType<typeof setTimeout> | undefined;

/** Browsers allow a sound only from a press on, so call it from one. */
export function unlockSound() {
  if (typeof AudioContext === "undefined") return;
  if (!context) {
    context = new AudioContext();
    context.addEventListener("statechange", follow);
  }
  if (context.state === "suspended") void context.resume();
  if (hasAsked) return follow();
  hasAsked = true;
  lead();
}

/** What should be heard now. It begins as soon as the browser allows it. */
export function setSound(next: Wanted | null, end: Date | null) {
  clearTimeout(preview);
  wanted = next;
  endsAt = end?.getTime() ?? null;
  follow();
}

/** A few seconds of a sound, while nothing runs. */
export function previewSound(name: SoundName | null, volume: number) {
  clearTimeout(preview);
  unlockSound();
  wanted = name && { name, volume };
  follow();
  if (!name) return;
  preview = setTimeout(() => {
    wanted = null;
    follow();
  }, PREVIEW_MS);
}
