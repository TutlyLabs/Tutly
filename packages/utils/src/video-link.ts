export type FoundLink =
  | {
      kind: "YOUTUBE";
      id: string;
      url: string;
      /** The address of a live stream. It stays the same for the recording. */
      isLive: boolean;
      startSec: number;
    }
  | {
      kind: "DRIVE";
      id: string;
      url: string;
      /** Files shared long ago cannot be opened without it. */
      resourceKey: string | null;
    }
  | { kind: "ZOOM_RECORDING"; url: string }
  | {
      kind: "MEETING";
      provider: "ZOOM" | "GOOGLE_MEET";
      url: string;
      meetingId: string | null;
    }
  | { kind: "NOT_A_VIDEO"; what: "PLAYLIST" | "FOLDER"; url: string }
  /** Any other page. It can only open in a new tab. */
  | { kind: "OTHER"; url: string };

const YOUTUBE_ID = /^[\w-]{11}$/;

function toUrl(text: string): URL | null {
  const embedded = /<iframe[^>]*\ssrc=["']([^"']+)["']/i.exec(text)?.[1];
  const link = (embedded ?? text).trim().replace(/&amp;/g, "&");
  if (!link || /\s/.test(link)) return null;
  const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(link);
  try {
    const url = new URL(hasScheme ? link : `https://${link}`);
    const isWeb = url.protocol === "https:" || url.protocol === "http:";
    return isWeb && url.hostname.includes(".") ? url : null;
  } catch {
    return null;
  }
}

/** "90", "90s" and "1m30s" are all a minute and a half. */
function secondsOf(value: string | null): number {
  const [, h, m, s] =
    /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(value ?? "") ?? [];
  return Number(h ?? 0) * 3600 + Number(m ?? 0) * 60 + Number(s ?? 0);
}

function onYouTube(url: URL, host: string): FoundLink {
  const [first = "", second = ""] = url.pathname.split("/").filter(Boolean);
  const id =
    host === "youtu.be"
      ? first
      : ["embed", "v", "e", "live", "shorts"].includes(first)
        ? second
        : (url.searchParams.get("v") ?? "");
  if (!YOUTUBE_ID.test(id)) {
    const isList = url.searchParams.has("list");
    return isList
      ? { kind: "NOT_A_VIDEO", what: "PLAYLIST", url: url.href }
      : { kind: "OTHER", url: url.href };
  }
  const { searchParams } = url;
  return {
    kind: "YOUTUBE",
    id,
    url: `https://www.youtube.com/watch?v=${id}`,
    isLive: first === "live",
    startSec: secondsOf(searchParams.get("t") ?? searchParams.get("start")),
  };
}

function onDrive(url: URL): FoundLink {
  const id =
    /\/file\/(?:u\/\d+\/)?d\/([\w-]+)/.exec(url.pathname)?.[1] ??
    (/^\/(?:open|uc)\b/.test(url.pathname) ? url.searchParams.get("id") : null);
  if (id) {
    const resourceKey = url.searchParams.get("resourcekey");
    const key = resourceKey ? `?resourcekey=${resourceKey}` : "";
    return {
      kind: "DRIVE",
      id,
      url: `https://drive.google.com/file/d/${id}/view${key}`,
      resourceKey,
    };
  }
  return url.pathname.includes("/folders/")
    ? { kind: "NOT_A_VIDEO", what: "FOLDER", url: url.href }
    : { kind: "OTHER", url: url.href };
}

function onZoom(url: URL): FoundLink {
  if (/\/rec(?:ording)?\//i.test(url.pathname))
    return { kind: "ZOOM_RECORDING", url: url.href };
  const meetingId = /\/(?:j|w|s|wc\/join|wc)\/(\d{9,12})/.exec(
    url.pathname,
  )?.[1];
  return meetingId || url.pathname.startsWith("/my/")
    ? {
        kind: "MEETING",
        provider: "ZOOM",
        url: url.href,
        meetingId: meetingId ?? null,
      }
    : { kind: "OTHER", url: url.href };
}

/** What a pasted link or embed code is. `null` when it is not a link. */
export function recogniseLink(
  text: string | null | undefined,
): FoundLink | null {
  const url = toUrl(text ?? "");
  if (!url) return null;
  const host = url.hostname.replace(/^(?:www|m|music)\./, "").toLowerCase();
  if (["youtube.com", "youtu.be", "youtube-nocookie.com"].includes(host))
    return onYouTube(url, host);
  if (host === "drive.google.com") return onDrive(url);
  if (host === "docs.google.com" && url.pathname.startsWith("/file/"))
    return onDrive(url);
  if (/(?:^|\.)zoom\.(?:us|com)$/.test(host)) return onZoom(url);
  const room = /^\/([a-z]{3}-[a-z]{4}-[a-z]{3})\b/.exec(url.pathname)?.[1];
  if (host === "meet.google.com" && room) {
    const provider = "GOOGLE_MEET" as const;
    return { kind: "MEETING", provider, url: url.href, meetingId: room };
  }
  return { kind: "OTHER", url: url.href };
}

/**
 * Drive's player inside a page. It starts at a second but reports nothing, so
 * jumping means loading it again.
 */
export function driveEmbed(
  { id, resourceKey }: { id: string; resourceKey: string | null },
  startSec = 0,
) {
  const query = new URLSearchParams();
  if (resourceKey) query.set("resourcekey", resourceKey);
  if (startSec > 0) query.set("t", String(Math.floor(startSec)));
  const text = query.toString();
  return `https://drive.google.com/file/d/${id}/preview${text && `?${text}`}`;
}

/** Two links to one video, such as a short and a long one. */
export function isSameVideo(
  a: string | null | undefined,
  b: string | null | undefined,
) {
  const [first, second] = [recogniseLink(a), recogniseLink(b)];
  if (!first || !second) return (a?.trim() || null) === (b?.trim() || null);
  if ("id" in first && "id" in second)
    return first.kind === second.kind && first.id === second.id;
  return first.url === second.url;
}

/** A small picture of the video. Drive only gives one for a shared file. */
export function pictureOf(link: FoundLink | null | undefined) {
  if (link?.kind === "YOUTUBE")
    return `https://i.ytimg.com/vi/${link.id}/mqdefault.jpg`;
  if (link?.kind === "DRIVE")
    return `https://drive.google.com/thumbnail?id=${link.id}&sz=w320`;
  return null;
}
