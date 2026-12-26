import type { Chapter } from "@tutly/utils/chapters";
import type { FoundLink } from "@tutly/utils/video-link";
import { MAX_VIDEO_SEC, parseChapters } from "@tutly/utils/chapters";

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
  /** From the description on YouTube. */
  chapters: Chapter[];
  lengthSec: number | null;
}

const answer = (
  access: LookedUp["access"],
  found: Partial<LookedUp> = {},
): LookedUp => ({
  title: null,
  madeBy: null,
  chapters: [],
  lengthSec: null,
  ...found,
  access,
});
const UNKNOWN = answer("UNKNOWN");
const textOf = (value: unknown) =>
  typeof value === "string" ? value.slice(0, 200) : null;

const askYouTubeData = createOutboundFetch({
  service: "YouTube",
  timeoutMs: TIMEOUT_MS,
});

/** "PT1H2M3S" in seconds. A stream that still runs has none. */
function secondsOf(duration: string | undefined) {
  const [, days, h, m, s] =
    /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(duration ?? "") ??
    [];
  const seconds =
    Number(days ?? 0) * 86_400 +
    Number(h ?? 0) * 3600 +
    Number(m ?? 0) * 60 +
    Number(s ?? 0);
  return seconds > 0 && seconds <= MAX_VIDEO_SEC ? seconds : null;
}

interface VideoList {
  items?: {
    snippet?: { description?: string };
    contentDetails?: { duration?: string };
  }[];
}

/** What only the data interface knows. Without a key it is left out. */
async function detailsOf(
  id: string,
): Promise<Pick<LookedUp, "chapters" | "lengthSec"> | undefined> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return;
  try {
    const query = new URLSearchParams({ part: "snippet,contentDetails", id });
    const response = await askYouTubeData(
      `https://www.googleapis.com/youtube/v3/videos?${query}`,
      { headers: { "X-Goog-Api-Key": key } },
    );
    if (!response.ok) return;
    const [video] = ((await response.json()) as VideoList).items ?? [];
    const { chapters } = parseChapters(video?.snippet?.description ?? "");
    return {
      // One time in a description is rarely a chapter.
      chapters: chapters.length > 1 ? chapters : [],
      lengthSec: secondsOf(video?.contentDetails?.duration),
    };
  } catch {
    // The title and the access matter more.
  }
}

async function onYouTube(url: string, id?: string): Promise<LookedUp> {
  const query = new URLSearchParams({ format: "json", url });
  const [response, details] = await Promise.all([
    askYouTube(`https://www.youtube.com/oembed?${query}`),
    id ? detailsOf(id) : undefined,
  ]);
  if (response.ok) {
    const { title, author_name } = (await response.json()) as {
      title?: unknown;
      author_name?: unknown;
    };
    return answer("OPEN", {
      ...details,
      title: textOf(title),
      madeBy: textOf(author_name),
    });
  }
  if (response.status === 401 || response.status === 403)
    return answer("PRIVATE");
  return response.status < 500 ? answer("MISSING") : UNKNOWN;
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
  if (!response.ok) return UNKNOWN;
  const name = /<title>([^<]{1,300}?)(?: - Google Drive)?<\/title>/.exec(
    await response.text(),
  )?.[1];
  return answer("OPEN", {
    title:
      name
        ?.replace(/&(?:amp|quot|#39|lt|gt);/g, (entity) => ENTITIES[entity]!)
        .replace(/\.(?:mp4|mov|mkv|webm|m4v|avi)$/i, "")
        .slice(0, 200) ?? null,
  });
}

export const isPlaylist = (
  link: FoundLink | null,
): link is Extract<FoundLink, { kind: "NOT_A_VIDEO" }> =>
  link?.kind === "NOT_A_VIDEO" && link.what === "PLAYLIST";

/** What a video is called, and whether students can open it. */
export async function lookUp(link: FoundLink | null): Promise<LookedUp> {
  try {
    if (link?.kind === "YOUTUBE") return await onYouTube(link.url, link.id);
    if (isPlaylist(link)) return await onYouTube(link.url);
    if (link?.kind === "DRIVE") return await onDrive(link.url);
  } catch {
    // Staff can add a class while the other service is down.
  }
  return answer("UNKNOWN");
}
