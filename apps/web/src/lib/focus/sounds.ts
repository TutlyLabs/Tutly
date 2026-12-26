/*
 * Quiet loops without words, calculated and not recorded: no file to load and no
 * licence to ask for. The same numbers come out on every device.
 */

import type { RoomSound } from "@tutly/utils/rooms";
import { ROOM_SOUNDS } from "@tutly/utils/rooms";

export const SOUND_NAMES = ROOM_SOUNDS;
export type SoundName = RoomSound;

export const SOUND_RATE = 32_000;
export const LOOP_SEC = 20;
/** The end of the noise runs into its beginning. */
const FADE_SEC = 2;
const LOUDNESS = 0.07;

const TAU = 2 * Math.PI;

type Random = () => number;

/** The same row of numbers for the same seed. */
function randomFrom(seed: number): Random {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

type Filter = (value: number) => number;

const lowPass = (hertz: number): Filter => {
  const share = 1 - Math.exp((-TAU * hertz) / SOUND_RATE);
  let held = 0;
  return (value) => (held += share * (value - held));
};
const highPass = (hertz: number): Filter => {
  const low = lowPass(hertz);
  return (value) => value - low(value);
};
/** Softer the higher it is, like most things outside. */
function pinkFrom(random: Random): () => number {
  let [a, b, c] = [0, 0, 0];
  return () => {
    const white = random() * 2 - 1;
    a = 0.99765 * a + white * 0.099046;
    b = 0.963 * b + white * 0.2965164;
    c = 0.57 * c + white * 1.0526913;
    return (a + b + c + white * 0.1848) * 0.2;
  };
}

const LENGTH = LOOP_SEC * SOUND_RATE;

/** Noise that has no seam where it starts again. */
function noise(next: (second: number) => number): Float32Array {
  const fade = FADE_SEC * SOUND_RATE;
  const samples = new Float32Array(LENGTH);
  for (let at = 0; at < LENGTH + fade; at += 1) {
    const value = next(at / SOUND_RATE);
    if (at < fade) samples[at] = value * Math.sin((at / fade) * (TAU / 4));
    else if (at < LENGTH) samples[at] = value;
    else {
      const share = (at - LENGTH) / fade;
      samples[at - LENGTH]! += value * Math.cos(share * (TAU / 4));
    }
  }
  return samples;
}

/** A tone that swells and dies away. It may run over the end into the start. */
function addTone(
  samples: Float32Array,
  {
    at,
    length,
    from,
    to = from,
    gain,
    attack = 0.1,
  }: {
    at: number;
    length: number;
    from: number;
    to?: number;
    gain: number;
    /** The part of its length in which it gets loud. */
    attack?: number;
  },
) {
  const first = Math.floor(at * SOUND_RATE);
  const count = Math.floor(length * SOUND_RATE);
  let phase = 0;
  for (let step = 0; step < count; step += 1) {
    const share = step / count;
    phase += (TAU * (from + (to - from) * share)) / SOUND_RATE;
    const swell = share < attack ? share / attack : (1 - share) / (1 - attack);
    samples[(first + step) % LENGTH]! += Math.sin(phase) * swell * swell * gain;
  }
}

/** Slow waves that fit the loop a whole number of times. */
const wave = (second: number, times: number, shift = 0) =>
  0.5 + 0.5 * Math.sin((TAU * times * second) / LOOP_SEC + shift);

const MAKERS: Record<SoundName, (random: Random) => Float32Array> = {
  rain(random) {
    const pink = pinkFrom(random);
    const [high, low] = [highPass(500), lowPass(7_000)];
    const samples = noise(
      (second) => low(high(pink())) * (0.85 + 0.15 * wave(second, 3)),
    );
    for (let drop = 0; drop < 45 * LOOP_SEC; drop += 1) {
      const from = 1_400 + random() * 3_600;
      addTone(samples, {
        at: random() * LOOP_SEC,
        length: 0.004 + random() * 0.012,
        from,
        to: from * 0.8,
        gain: 0.05 + 0.2 * random() ** 3,
      });
    }
    return samples;
  },
  river(random) {
    const pink = pinkFrom(random);
    const [high, low, deep] = [highPass(250), lowPass(1_500), lowPass(320)];
    const samples = noise((second) => {
      const value = pink();
      const near = low(high(value)) * (0.6 + 0.4 * wave(second, 7));
      return near + deep(value) * (0.5 + 0.5 * wave(second, 4, 2));
    });
    for (let bubble = 0; bubble < 9 * LOOP_SEC; bubble += 1) {
      const from = 320 + random() * 620;
      addTone(samples, {
        at: random() * LOOP_SEC,
        length: 0.03 + random() * 0.06,
        from,
        to: from * 1.35,
        gain: 0.03 + 0.08 * random() ** 2,
        attack: 0.3,
      });
    }
    return samples;
  },
  birds(random) {
    const pink = pinkFrom(random);
    const low = lowPass(600);
    const samples = noise(
      (second) => low(pink()) * (0.3 + 0.25 * wave(second, 3)),
    );
    for (let song = 0; song < 9; song += 1) {
      const at = ((song + random() * 0.7) * LOOP_SEC) / 9;
      const pitch = 2_500 + random() * 1_900;
      const gain = 0.05 + random() * 0.09;
      const count = 2 + Math.floor(random() * 5);
      const gap = 0.12 + random() * 0.13;
      const bend = random() < 0.5 ? 1.22 : 0.8;
      for (let note = 0; note < count; note += 1) {
        const from = pitch * (1 + (random() - 0.5) * 0.08);
        addTone(samples, {
          at: at + note * gap,
          length: gap * 0.6,
          from,
          to: from * bend,
          gain,
          attack: 0.25,
        });
      }
    }
    return samples;
  },
  fan(random) {
    const pink = pinkFrom(random);
    const [low, softer] = [lowPass(420), lowPass(900)];
    return noise((second) => {
      const air = softer(low(pink())) * (0.94 + 0.06 * wave(second, 60));
      const motor =
        Math.sin(TAU * 98 * second) * 0.012 +
        Math.sin(TAU * 196 * second) * 0.006;
      return air + motor;
    });
  },
  night(random) {
    const pink = pinkFrom(random);
    const low = lowPass(260);
    const samples = noise(
      (second) => low(pink()) * (0.4 + 0.2 * wave(second, 2)),
    );
    const crickets = [
      { pitch: 4_150, every: 20 / 27, gain: 0.03, shift: 0 },
      { pitch: 4_620, every: 20 / 21, gain: 0.018, shift: 0.31 },
    ];
    for (const { pitch, every, gain, shift } of crickets)
      for (let call = 0; call * every < LOOP_SEC - 0.01; call += 1)
        for (let pulse = 0; pulse < 3; pulse += 1)
          addTone(samples, {
            at: shift + call * every + pulse * 0.045,
            length: 0.032,
            from: pitch,
            gain: gain * (0.8 + 0.2 * random()),
            attack: 0.4,
          });
    return samples;
  },
};

/** All of them equally loud, and none of them ever clips. */
function leveled(samples: Float32Array): Float32Array {
  let sum = 0;
  let peak = 0;
  for (const value of samples) {
    sum += value * value;
    peak = Math.max(peak, Math.abs(value));
  }
  const usual = Math.sqrt(sum / samples.length);
  const gain = Math.min(LOUDNESS / usual, 0.9 / peak);
  return samples.map((value) => value * gain);
}

export const makeSound = (name: SoundName): Float32Array =>
  leveled(MAKERS[name](randomFrom(SOUND_NAMES.indexOf(name) + 1)));
