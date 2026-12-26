import { spawn } from "node:child_process";

import type { Toolchain } from "./toolchains.js";
import { env } from "../env.js";
import { logger } from "../logger.js";
import { Box } from "./box.js";

type Image = Toolchain["image"];

export const imageOf = (image: Image) => `${env.CODE_IMAGE_PREFIX}${image}`;

/** Whether it is on this server. Images are only added by hand. */
export const hasImage = (image: Image) =>
  new Promise<boolean>((resolve) => {
    const child = spawn("docker", ["image", "inspect", imageOf(image)], {
      stdio: "ignore",
    });
    child.on("error", () => resolve(false));
    child.on("exit", (code) => resolve(code === 0));
  });

/**
 * One container of each image waits for work, so that nobody waits for its
 * start. It is used once, then the next one is started.
 */
const waiting = new Map<Image, Promise<Box>>();

function prepare(image: Image) {
  const box = new Box(imageOf(image));
  const ready = box.ready();
  ready.catch((err: unknown) => {
    waiting.delete(image);
    logger.error({ err, image }, "could not start a container for code");
  });
  waiting.set(image, ready);
}

export async function withBox<T>(
  image: Image,
  work: (_box: Box) => Promise<T>,
): Promise<T> {
  let box = await waiting.get(image)?.catch(() => undefined);
  waiting.delete(image);
  // It may have been stopped while it was waiting.
  if (!box?.isAlive) box = await new Box(imageOf(image)).ready();
  try {
    return await work(box);
  } finally {
    box.close();
    prepare(image);
  }
}

export async function warmUp(images: Iterable<Image>) {
  for (const image of new Set(images)) {
    if (!waiting.has(image)) prepare(image);
    await waiting.get(image)?.catch(() => undefined);
  }
}

export async function coolDown() {
  const boxes = await Promise.allSettled(waiting.values());
  waiting.clear();
  for (const box of boxes) if (box.status === "fulfilled") box.value.close();
}
