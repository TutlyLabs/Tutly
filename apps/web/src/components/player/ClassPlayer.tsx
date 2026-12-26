"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Check, Play } from "lucide-react";
import { toast } from "sonner";

import { OfflineDownloadButton } from "@/components/OfflineDownloadButton";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { cn, formatDurationSeconds } from "@tutly/utils";
import { recogniseLink } from "@tutly/utils/video-link";

import { usePlayer, usePlayerState } from "./context";
import { DrivePicture } from "./DrivePicture";
import { PlayerBar } from "./PlayerBar";
import { useFullScreen } from "./use-full-screen";
import { useKeepPlace } from "./use-keep-place";
import { useOfflineCopy } from "./use-offline-copy";
import { usePlayerKeys } from "./use-player-keys";
import { YouTubePicture } from "./YouTubePicture";

const UploadPicture = dynamic(() =>
  import("./UploadPicture").then((module) => module.UploadPicture),
);

export type ClassVideo = RouterOutputs["classes"]["getClassDetails"]["video"];

export interface EndOfClass {
  /** "Class 21 is done". */
  title: string;
  text?: string;
  nextHref?: string;
}

const LINK =
  "whitespace-nowrap text-[#c4c4c4] underline underline-offset-3 hover:text-white";

/** The picture with its bar underneath, for every source that plays here. */
export function ClassPlayer({
  classId,
  courseId,
  video,
  title,
  viewerLabel,
  end,
  live = null,
  onChapters,
  className,
}: {
  classId: string;
  courseId: string;
  video: ClassVideo;
  title: string;
  /** Marks a copy that is saved for offline. */
  viewerLabel?: string;
  end: EndOfClass;
  /** Runs now. */
  live?: { since: string } | null;
  onChapters?: () => void;
  className?: string;
}) {
  const player = usePlayer();
  const { ref, mode, toggle } = useFullScreen<HTMLElement>();
  const link = recogniseLink(video.videoLink);
  const isUpload = video.videoType === "HLS";
  const startAtSec = useKeepPlace(
    player,
    video.can.resume && !live ? video.id : undefined,
    isUpload
      ? (video.hlsPlaylistUrl ?? "")
      : link?.kind === "YOUTUBE"
        ? link.id
        : "",
  );
  usePlayerKeys(player, video.chapters, toggle);
  const offlineCopy = useOfflineCopy(video.id);
  const hasEnded = usePlayerState((state) => state.hasEnded);
  const error = usePlayerState((state) => state.error);

  const isDrive = link?.kind === "DRIVE" && !isUpload;
  const picture =
    isUpload && video.hlsPlaylistUrl ? (
      <>
        <UploadPicture
          src={offlineCopy ?? video.hlsPlaylistUrl}
          isLocal={offlineCopy !== null}
          title={title}
          poster={video.thumbnailUrl}
          captionsUrl={video.captionsUrl}
          startAtSec={startAtSec}
        />
        {hasEnded ? <End {...end} /> : <Start resumeAtSec={startAtSec} />}
        {/* Only in the installed app. */}
        <div className="absolute top-3 right-3">
          <OfflineDownloadButton
            videoId={video.id}
            playlistUrl={video.hlsPlaylistUrl}
            title={title}
            classId={classId}
            courseId={courseId}
            thumbnailUrl={video.thumbnailUrl}
            durationSec={video.duration}
            viewerLabel={viewerLabel}
          />
        </div>
      </>
    ) : link?.kind === "YOUTUBE" ? (
      <YouTubePicture id={link.id} title={title} startAtSec={startAtSec} />
    ) : isDrive ? (
      <DrivePicture
        id={link.id}
        resourceKey={link.resourceKey}
        title={title}
        canJump={video.can.jumpToChapter}
      />
    ) : null;

  return (
    <section
      ref={ref}
      aria-label="Video"
      className={cn(
        "md:rounded-panel isolate flex flex-col overflow-hidden bg-[#131313] text-white dark:shadow-[0_0_0_1px_#ffffff14]",
        className,
        mode && "rounded-none!",
        mode === "PAGE" && "fixed! inset-0! z-50 m-0!",
      )}
    >
      <div
        className={cn(
          "relative",
          // Drive shows its own pages on white.
          isDrive ? "bg-panel" : "bg-[#1a1a1a]",
          mode ? "min-h-0 flex-1" : "aspect-video",
        )}
      >
        {picture}
      </div>
      {error ? (
        <PlayError words={error} url={link?.url ?? null} />
      ) : isDrive ? (
        <DriveBar classId={classId} videoId={video.id} url={link.url} />
      ) : (
        <PlayerBar
          chapters={video.chapters}
          resumeAtSec={live ? null : startAtSec}
          resumeInBar={!isUpload}
          live={live}
          // On YouTube nothing may stand on the picture, so it says so here.
          end={
            !isUpload && (
              <>
                <span className="truncate font-semibold">{end.title}</span>
                {end.nextHref && (
                  <Link href={end.nextHref} className={LINK}>
                    Next class
                  </Link>
                )}
              </>
            )
          }
          isFull={mode !== null}
          onFull={toggle}
          onChapters={onChapters}
        />
      )}
    </section>
  );
}

/** Before the first play. Only on our own picture. */
function Start({ resumeAtSec }: { resumeAtSec: number | null | undefined }) {
  const player = usePlayer();
  const hasStarted = usePlayerState((state) => state.hasStarted);
  const isReady = usePlayerState((state) => state.isReady);
  if (hasStarted) return null;
  return (
    <button
      type="button"
      onClick={player.play}
      disabled={!isReady}
      className="absolute inset-0 grid cursor-pointer place-content-center justify-items-center gap-3 bg-black/40"
    >
      <span className="grid size-13.5 place-items-center rounded-full bg-white pl-0.75 text-[#17181c] md:size-18">
        <Play className="size-6.5 fill-current" aria-hidden />
      </span>
      <b
        className={cn(
          "rounded-full bg-[#0e0e0e]/80 px-3.25 py-1 text-[0.90625rem] font-semibold",
          !resumeAtSec && "sr-only",
        )}
      >
        {resumeAtSec
          ? `Resume at ${formatDurationSeconds(resumeAtSec)}`
          : "Play"}
      </b>
    </button>
  );
}

function End({ title, text, nextHref }: EndOfClass) {
  const player = usePlayer();
  return (
    <div className="absolute inset-0 grid place-content-center justify-items-center bg-[#0e0e0e]/85 px-6 text-center">
      <h2 className="text-[1.3125rem] leading-tight font-[650] tracking-[-0.03em] md:text-2xl">
        {title}
      </h2>
      {text && <p className="mt-1 text-[#c4c4c4] max-md:text-sm">{text}</p>}
      <div className="mt-3 flex gap-2 md:mt-5 md:gap-2.5">
        {nextHref && (
          <Button asChild className="bg-white text-[#17181c] hover:bg-white/90">
            <Link href={nextHref}>Next class</Link>
          </Button>
        )}
        <Button
          onClick={() => player.jumpTo(0)}
          className="bg-white/14 text-white hover:bg-white/22"
        >
          Watch again
        </Button>
      </div>
    </div>
  );
}

function PlayError({ words, url }: { words: string; url: string | null }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 text-[0.875rem] md:px-5">
      <span className="min-w-0 flex-1">{words}</span>
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className={LINK}
        >
          Open it in a new tab
        </a>
      )}
    </div>
  );
}

/** Drive's player reports nothing, so being done is the student's own word. */
function DriveBar({
  classId,
  videoId,
  url,
}: {
  classId: string;
  videoId: string;
  url: string;
}) {
  return (
    <div className="flex items-center gap-2.5 py-2.25 pr-3 pl-4 text-[0.875rem] md:py-2.75 md:pl-5">
      <DriveLogo />
      <span className="max-md:hidden">Google Drive</span>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(LINK, "md:ml-2")}
      >
        Open in Drive
      </a>
      <MarkAsDone classId={classId} videoId={videoId} />
    </div>
  );
}

export function MarkAsDone({
  classId,
  videoId,
  onPage = false,
}: {
  classId: string;
  videoId: string;
  /** Stands on the page and not on the dark bar. */
  onPage?: boolean;
}) {
  const utils = api.useUtils();
  const { data } = api.videos.getProgress.useQuery({ videoId });
  const setDone = api.classPage.setDone.useMutation({
    onSuccess: ({ doneAt }) =>
      utils.videos.getProgress.setData({ videoId }, (last) => ({
        positionSec: 0,
        durationSec: null,
        updatedAt: new Date(),
        watched: [],
        ...last,
        completedAt: doneAt,
      })),
    onError: () => toast.error("Could not save that. Try again."),
  });
  if (data === undefined) return null;
  if (data?.completedAt) {
    return (
      <span className="ml-auto flex h-9 items-center gap-1.75 pr-2 font-semibold whitespace-nowrap">
        <Check className="size-4.25" aria-hidden />
        Done
        <button
          type="button"
          disabled={setDone.isPending}
          onClick={() => setDone.mutate({ classId, done: false })}
          className={cn(
            "ml-1.75 cursor-pointer font-normal",
            onPage
              ? "text-muted-foreground hover:text-foreground underline underline-offset-3"
              : LINK,
          )}
        >
          Undo
        </button>
      </span>
    );
  }
  return (
    <button
      type="button"
      disabled={setDone.isPending}
      onClick={() => setDone.mutate({ classId, done: true })}
      className={cn(
        "flex h-9 cursor-pointer items-center rounded-full px-3.75 font-semibold whitespace-nowrap",
        onPage
          ? "bg-secondary text-secondary-foreground hover:bg-secondary/80 h-10"
          : "ml-auto bg-white/12 hover:bg-white/20",
      )}
    >
      Mark as done
    </button>
  );
}

const DriveLogo = () => (
  <svg viewBox="0 0 87.3 78" width="20" height="18" aria-hidden>
    <path
      fill="#0066da"
      d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z"
    />
    <path
      fill="#00ac47"
      d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z"
    />
    <path
      fill="#ea4335"
      d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z"
    />
    <path
      fill="#00832d"
      d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z"
    />
    <path
      fill="#2684fc"
      d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"
    />
    <path
      fill="#ffba00"
      d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z"
    />
  </svg>
);
