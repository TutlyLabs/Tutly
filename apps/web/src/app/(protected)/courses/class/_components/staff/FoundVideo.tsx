"use client";

import { useState } from "react";
import {
  ExternalLink,
  FileVideo,
  ListVideo,
  Lock,
  SearchX,
  Video,
  X,
} from "lucide-react";

import { DriveLogo } from "@/components/player/DriveLogo";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Panel } from "@tutly/ui/panel";
import { cn, formatDurationSeconds } from "@tutly/utils";
import { pictureOf, type FoundLink } from "@tutly/utils/video-link";

const YouTubeLogo = () => (
  <svg viewBox="0 0 28 20" width="28" aria-hidden>
    <rect width="28" height="20" rx="5" fill="#f00" />
    <path d="m11 5.6 8 4.4-8 4.4z" fill="#fff" />
  </svg>
);

interface Words {
  mark: React.ReactNode;
  /** The logo of a brand stands on white. */
  isBrand?: boolean;
  title: string;
  facts: string;
  text: string;
}

function wordsFor(link: FoundLink, isLive: boolean): Words {
  switch (link.kind) {
    case "YOUTUBE":
      return {
        mark: <YouTubeLogo />,
        isBrand: true,
        title: isLive ? "YouTube, live" : "YouTube",
        facts: "Plays in Tutly",
        text: isLive
          ? "The recording stays in the same place afterwards."
          : "Students can jump to a time and go on where they stopped.",
      };
    case "DRIVE":
      return {
        mark: <DriveLogo width={26} />,
        isBrand: true,
        title: "Google Drive",
        facts: "Plays in Tutly",
        text: "Students can start at a chapter. Drive does not say how far they are.",
      };
    case "ZOOM_RECORDING":
      return {
        mark: <Video aria-hidden />,
        title: "Zoom recording",
        facts: "Opens on Zoom, in a new tab",
        text: "On Zoom a recording can expire.",
      };
    case "MEETING":
      return {
        mark: <Video aria-hidden />,
        title: link.provider === "ZOOM" ? "Zoom meeting" : "Google Meet",
        facts: "Opens in a new tab",
        text: "Add the recording here afterwards.",
      };
    case "NOT_A_VIDEO":
      return {
        mark: <ListVideo aria-hidden />,
        title: link.what === "PLAYLIST" ? "A playlist" : "A folder in Drive",
        facts: "Not one video",
        text: "Open it, choose the video, and paste that link.",
      };
    case "OTHER":
      return {
        mark: <ExternalLink aria-hidden />,
        title: new URL(link.url).hostname.replace(/^www\./, ""),
        facts: "Opens in a new tab",
        text: "Tutly cannot play this page.",
      };
  }
}

const PROBLEMS = {
  PRIVATE: {
    mark: <Lock aria-hidden />,
    title: "Not everybody can open this",
    DRIVE:
      "In Drive choose Share, then “Anyone with the link”. Until then only people you added can watch, signed in to Google.",
    YOUTUBE:
      "Make the video public or unlisted, and allow other pages to show it.",
  },
  MISSING: {
    mark: <SearchX aria-hidden />,
    title: "Nothing is there",
    DRIVE: "The file was deleted, or the link is not complete.",
    YOUTUBE: "The video was deleted, or the link is not complete.",
  },
};

/** Why students cannot watch it, or `null`. */
export const problemOf = (
  link: FoundLink,
  access: string | null | undefined,
) =>
  (link.kind === "DRIVE" || link.kind === "YOUTUBE") &&
  (access === "PRIVATE" || access === "MISSING")
    ? { ...PROBLEMS[access], text: PROBLEMS[access][link.kind] }
    : null;

/** The picture of the video, and until there is one the logo. */
function Mark({
  picture,
  isBrand,
  children,
}: {
  picture: string | null;
  isBrand: boolean;
  children: React.ReactNode;
}) {
  const [state, setState] = useState<"LOADING" | "SHOWN" | "NONE">("LOADING");
  const isShown = picture !== null && state === "SHOWN";
  return (
    <>
      {picture && state !== "NONE" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={picture}
          alt=""
          // Google refuses pictures when it hears where they are shown.
          referrerPolicy="no-referrer"
          width={128}
          height={72}
          onLoad={() => setState("SHOWN")}
          onError={() => setState("NONE")}
          className={cn(
            "h-18 w-32 shrink-0 rounded-lg object-cover max-sm:h-13.5 max-sm:w-24",
            !isShown && "hidden",
          )}
        />
      )}
      {!isShown && (
        <span
          className={cn(
            "rounded-box grid size-11 shrink-0 place-items-center [&_svg]:max-h-5.5",
            isBrand ? "bg-white" : "bg-track",
          )}
        >
          {children}
        </span>
      )}
    </>
  );
}

/** What a pasted link is, and whether students can open it. */
export function FoundVideo({
  link,
  isLive,
  onRemove,
  children,
}: {
  link: FoundLink;
  isLive: boolean;
  onRemove: () => void;
  children?: React.ReactNode;
}) {
  const { data, isFetching, refetch } = useLookedUp(link);
  const problem = problemOf(link, data?.access);
  const words = wordsFor(link, isLive);
  const name = link.kind === "DRIVE" ? data?.title : null;
  const length = data?.lengthSec ? formatDurationSeconds(data.lengthSec) : null;
  return (
    <Panel
      role="status"
      className="mt-2.5 flex items-start gap-3.5 px-4.5 py-4 text-[0.90625rem]"
    >
      <Mark
        // Another link gets its own picture.
        key={link.url}
        picture={problem ? null : pictureOf(link)}
        isBrand={!!words.isBrand && !problem}
      >
        {problem?.mark ?? words.mark}
      </Mark>
      <div className="min-w-0 flex-1">
        <b className="block truncate text-[0.96875rem] leading-snug font-semibold">
          {problem?.title ?? name ?? words.title}
        </b>
        <p className="text-muted-foreground">
          {problem || name ? words.title : (length ?? words.facts)}
        </p>
        <p className="mt-1.5">{problem?.text ?? words.text}</p>
        {problem && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-3"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            {isFetching ? "Checking" : "Check again"}
          </Button>
        )}
        {children}
      </div>
      <button
        type="button"
        aria-label="Remove the video"
        onClick={onRemove}
        className="text-muted-foreground hover:text-foreground relative cursor-pointer after:absolute after:-inset-3"
      >
        <X className="size-4.25" aria-hidden />
      </button>
    </Panel>
  );
}

/** Only YouTube and Drive can be asked. */
export const useLookedUp = (link: FoundLink | null) =>
  api.classPage.lookUpLink.useQuery(
    { link: link?.url ?? "" },
    {
      enabled: link?.kind === "YOUTUBE" || link?.kind === "DRIVE",
      staleTime: 60_000,
    },
  );

/** The video of a class that was uploaded to Tutly. */
export function UploadedVideo({ onReplace }: { onReplace: () => void }) {
  return (
    <Panel className="mt-2.5 flex items-center gap-3.5 px-4.5 py-4">
      <span className="bg-track rounded-box grid size-11 place-items-center">
        <FileVideo className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <b className="font-semibold">Uploaded video</b>
        <p className="text-muted-foreground text-small">Plays in Tutly</p>
      </div>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="bg-track"
        onClick={onReplace}
      >
        Replace
      </Button>
    </Panel>
  );
}
