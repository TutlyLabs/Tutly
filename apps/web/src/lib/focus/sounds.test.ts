import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import { LOOP_SEC, makeSound, SOUND_NAMES, SOUND_RATE } from "./sounds";

describe.each(SOUND_NAMES)("%s", (name) => {
  const samples = makeSound(name);

  it("is a whole loop and never clips", () => {
    expect(samples).toHaveLength(LOOP_SEC * SOUND_RATE);
    const peak = samples.reduce(
      (most, one) => Math.max(most, Math.abs(one)),
      0,
    );
    expect(peak).toBeLessThanOrEqual(0.901);
    expect(peak).toBeGreaterThan(0.05);
  });

  it("is as loud at its end as at its start, without a click", () => {
    const loudness = (from: number) => {
      const part = samples.slice(from, from + SOUND_RATE);
      return Math.sqrt(
        part.reduce((sum, one) => sum + one * one, 0) / part.length,
      );
    };
    const ratio = loudness(0) / loudness(samples.length - SOUND_RATE);
    expect(ratio).toBeGreaterThan(0.4);
    expect(ratio).toBeLessThan(2.5);
    let widest = 0;
    for (let at = 1; at < samples.length; at += 1)
      widest = Math.max(widest, Math.abs(samples[at]! - samples[at - 1]!));
    expect(Math.abs(samples[0]! - samples.at(-1)!)).toBeLessThanOrEqual(widest);
  });

  it("is the same on every device", () => {
    const sum = (values: Float32Array) =>
      createHash("sha1").update(values).digest("hex");
    expect(sum(makeSound(name))).toBe(sum(samples));
  });
});
