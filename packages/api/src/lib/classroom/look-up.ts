import type { FoundLink } from "@tutly/utils/video-link";

import { createOutboundFetch } from "../outbound";

const TIMEOUT_MS = 5_000;
const askYouTube = createOutboundFetch({
  service: "YouTube",
  timeoutMs: TIMEOUT_MS,
});
const askDrive = createOutboundFetch({
  service: "Google Drive",
  timeoutMs: TIMEOUT_MS,
});

export interface LookedUp {
  title: string | null;
  /** The channel on YouTube. */
  madeBy: string | null;
  /** `UNKNOWN` when nobody was asked, or nobody answered. */
  access: "OPEN" | "PRIVATE" | "MISSING" | "UNKNOWN";
}

const answer = (access: LookedUp["access"]): LookedUp => ({
  title: null,
  madeBy: null,
  access,
});
const textOf = (value: unknown) =>
  typeof value === "string" ? value.slice(0, 200) : null;

async function onYouTube(url: string): Promise<LookedUp> {
  const query = new URLSearchParams({ format: "json", url });
  const response = await askYouTube(`https://www.youtube.com/oembed?${query}`);
  if (response.ok) {
    const { title, author_name } = (await response.json()) as {
      title?: unknown;
      author_name?: unknown;
    };
    return {
      title: textOf(title),
      madeBy: textOf(author_name),
      access: "OPEN",
    };
  }
  if (response.status === 401 || response.status === 403)
    return answer("PRIVATE");
  return answer(response.status < 500 ? "MISSING" : "UNKNOWN");
}

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&quot;": '"',
  "&#39;": "'",
  "&lt;": "<",
  "&gt;": ">",
};

/** Drive sends everybody who is not signed in away from a private file. */
async function onDrive(url: string): Promise<LookedUp> {
  const response = await askDrive(url, { redirect: "manual" });
  if (response.status >= 300 && response.status < 400) return answer("PRIVATE");
  if (response.status === 404) return answer("MISSING");
  if (!response.ok) return answer("UNKNOWN");
  const name = /<title>([^<]{1,300}?)(?: - Google Drive)?<\/title>/.exec(
    await response.text(),
  )?.[1];
  return {
    madeBy: null,
    title:
      name
        ?.replace(/&(?:amp|quot|#39|lt|gt);/g, (entity) => ENTITIES[entity]!)
        .replace(/\.(?:mp4|mov|mkv|webm|m4v|avi)$/i, "")
        .slice(0, 200) ?? null,
    access: "OPEN",
  };
}

export const isPlaylist = (
  link: FoundLink | null,
): link is Extract<FoundLink, { kind: "NOT_A_VIDEO" }> =>
  link?.kind === "NOT_A_VIDEO" && link.what === "PLAYLIST";

/** The title of a video, and whether students can open it. */
export async function lookUp(link: FoundLink | null): Promise<LookedUp> {
  try {
    if (link?.kind === "YOUTUBE" || isPlaylist(link))
      return await onYouTube(link.url);
    if (link?.kind === "DRIVE") return await onDrive(link.url);
  } catch {
    // Staff can add a class while the other service is down.
  }
  return answer("UNKNOWN");
}
