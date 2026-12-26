import type { RouterInputs } from "@/trpc/react";
import type { Chapter } from "@tutly/utils/chapters";
import { recogniseLink, type FoundLink } from "@tutly/utils/video-link";

type CreateInput = RouterInputs["classes"]["createClass"];
/** What a class gets from its video or meeting. */
export type VideoPart = Pick<
  CreateInput,
  | "videoLink"
  | "videoType"
  | "videoId"
  | "classType"
  | "liveProvider"
  | "startTime"
  | "endTime"
  | "meetingUrl"
  | "meetingId"
  | "meetingPasscode"
  | "chapters"
>;

export interface PastedLink {
  link: FoundLink | null;
  meetingId: string | null;
  passcode: string | null;
}

/** "84622109917" is easier to type as "846 2210 9917". */
export function spacedId(id: string) {
  if (/^\d{9,10}$/.test(id))
    return id.replace(/^(\d{3})(\d{3})(\d+)$/, "$1 $2 $3");
  return id.replace(/^(\d{3})(\d{4})(\d{4})$/, "$1 $2 $3");
}

/**
 * A link, an embed code, or a whole invitation with ID and passcode. The `pwd`
 * inside a Zoom link is coded, so it is never shown as the passcode.
 */
export function readPasted(text: string): PastedLink {
  const single = recogniseLink(text);
  const url = /https?:\/\/[^\s<>"']+/i.exec(text)?.[0].replace(/[.,;)]+$/, "");
  const link = single ?? recogniseLink(url);
  const written = /meeting id\s*:?\s*([\d ]{9,15})/i.exec(text)?.[1];
  const inLink = link?.kind === "MEETING" ? link.meetingId : null;
  const id = written?.replace(/\D/g, "") ?? inLink;
  return {
    link,
    meetingId: id ? spacedId(id) : null,
    passcode: /passcode\s*:?\s*(\S{1,40})/i.exec(text)?.[1] ?? null,
  };
}

export interface ClassDraft {
  link: FoundLink | null;
  /** Added after a meeting. A stream is its own recording. */
  recording: FoundLink | null;
  /** An upload counts more than a link. */
  uploadedId: string | null;
  isLive: boolean;
  /** "2026-12-24", on the clock of whoever adds the class. */
  date: string;
  startsAt: string;
  endsAt: string;
  meetingId: string;
  passcode: string;
  chapters: Chapter[];
}

/** A stream on YouTube plays in Tutly, a meeting opens somewhere else. */
export const canBeLive = (link: FoundLink | null) =>
  link === null || link.kind === "YOUTUBE" || link.kind === "MEETING";

const at = (date: string, time: string) =>
  new Date(`${date}T${time}`).toISOString();

/** Why the class cannot be added yet, in one sentence, or `null`. */
export function whatIsMissing({
  link,
  recording,
  isLive,
  startsAt,
  endsAt,
  date,
}: ClassDraft): string | null {
  if (!date) return "Choose a date";
  const wrong = [link, recording].find((item) => item?.kind === "NOT_A_VIDEO");
  if (wrong?.kind === "NOT_A_VIDEO") {
    return wrong.what === "PLAYLIST"
      ? "This is a playlist. Paste the link of one video"
      : "This is a folder. Paste the link of one video";
  }
  if (!isLive) return null;
  if (!startsAt || !endsAt) return "Say when it starts and ends";
  if (endsAt <= startsAt) return "The end must be after the start";
  return recording?.kind === "MEETING"
    ? "This is a link to join, not a recording"
    : null;
}

/** The video itself. Any other page opens in a new tab. */
function videoOf(link: FoundLink | null, uploadedId: string | null) {
  if (uploadedId) {
    return {
      videoType: "HLS",
      videoLink: null,
      videoId: uploadedId,
    } as const;
  }
  switch (link?.kind) {
    case "YOUTUBE":
    case "DRIVE":
      return { videoType: link.kind, videoLink: link.url };
    case "ZOOM_RECORDING":
      return { videoType: "ZOOM", videoLink: link.url } as const;
    case "OTHER":
      return { videoType: "DRIVE", videoLink: link.url } as const;
    default:
      return { videoType: "DRIVE", videoLink: null } as const;
  }
}

export function toVideoPart(draft: ClassDraft): VideoPart {
  const { link, recording, uploadedId, date, chapters } = draft;
  const passcode = draft.passcode.trim() || null;
  if (!draft.isLive || !canBeLive(link)) {
    const video = videoOf(link, uploadedId);
    return {
      ...video,
      classType: "RECORDED",
      liveProvider: null,
      startTime: null,
      endTime: null,
      meetingUrl: null,
      meetingId: null,
      meetingPasscode: video.videoType === "ZOOM" ? passcode : null,
      chapters,
    };
  }
  const meeting = link?.kind === "MEETING" ? link : null;
  const stream = link?.kind === "YOUTUBE" ? link : null;
  return {
    ...videoOf(stream ?? recording, uploadedId),
    classType: "LIVE",
    startTime: at(date, draft.startsAt),
    endTime: at(date, draft.endsAt),
    liveProvider: meeting?.provider ?? null,
    meetingUrl: meeting?.url ?? null,
    meetingId: draft.meetingId.trim() || null,
    meetingPasscode: passcode,
    chapters,
  };
}

/** The number after the last one, for a class without a name. */
export const nextNumber = (classes: readonly { number: number | null }[]) =>
  Math.max(0, ...classes.map(({ number }) => number ?? 0)) + 1;
