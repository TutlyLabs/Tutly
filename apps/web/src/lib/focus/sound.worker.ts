import type { SoundName } from "./sounds";
import { makeSound } from "./sounds";

/** Takes a moment on a slow phone, so it does not hold up the page. */
self.onmessage = ({ data }: MessageEvent<SoundName>) => {
  const samples = makeSound(data);
  self.postMessage(samples, { transfer: [samples.buffer] });
};
