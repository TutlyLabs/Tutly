import type { InstalledLanguage, Language } from "@tutly/utils/code-run";
import { LANGUAGE_IDS } from "@tutly/utils/code-run";

import type { Toolchain } from "./toolchains.js";
import { logger } from "../logger.js";
import { hasImage, warmUp, withBox } from "./pool.js";
import { TOOLCHAINS } from "./toolchains.js";

const versions = new Map<Language, string>();

async function versionOf(language: Language) {
  const { image, version } = TOOLCHAINS[language];
  const { exitCode, stdout, stderr } = await withBox(image, (box) =>
    box.run("runner", version, "", {
      cpuMs: 10_000,
      memoryKb: 512 * 1024,
      outputBytes: 4096,
    }),
  );
  if (exitCode !== 0) throw new Error(stderr);
  return /\d+(\.\d+)+/.exec(stdout || stderr)?.[0] ?? stdout.trim();
}

/** Images are added to the server by hand, so this looks again every time. */
export async function findLanguages() {
  const images = new Map<Toolchain["image"], boolean>();
  for (const language of LANGUAGE_IDS) {
    const { image } = TOOLCHAINS[language];
    if (!images.has(image)) images.set(image, await hasImage(image));
    if (!images.get(image)) {
      versions.delete(language);
    } else if (!versions.has(language)) {
      try {
        versions.set(language, await versionOf(language));
      } catch (err) {
        logger.error({ err, language }, "a language does not start");
      }
    }
  }
  await warmUp(
    [...images].flatMap(([image, isThere]) => (isThere ? image : [])),
  );
  logger.info({ languages: Object.fromEntries(versions) }, "languages found");
}

export const installedLanguages = (): InstalledLanguage[] =>
  [...versions].map(([language, version]) => ({ language, version }));

export const isInstalled = (language: Language) => versions.has(language);
