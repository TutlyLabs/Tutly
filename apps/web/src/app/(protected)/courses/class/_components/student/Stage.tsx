"use client";

import dynamic from "next/dynamic";
import { Copy } from "lucide-react";
import { toast } from "sonner";

import type { Outline } from "@/components/learn/ClassRow";
import type { SessionUser } from "@/lib/auth";
import { getLiveStatus } from "@/lib/live-class";
import type { EmbeddedVideo } from "@/lib/video-link";
import { capital, dayName, timeOfDay } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import { Panel } from "@tutly/ui/panel";
import { cn } from "@tutly/utils";
import { classTitle } from "@tutly/utils/titles";

import type { ClassDetails } from "./StudentClass";

const HlsVideoPlayer = dynamic(() => import("../videoEmbeds/HlsVideoPlayer"));
const VideoPlayer = dynamic(() => import("../videoEmbeds/VideoPlayer"));

const FRAME =
  "relative isolate w-full overflow-hidden aspect-video md:rounded-panel";
const DARK = "bg-[#1a1a1a] text-white dark:shadow-[0_0_0_1px_#ffffff14]";
/** Drive shows its own pages on white. */
const LIGHT = "bg-panel shadow-[0_0_0_1px_var(--line)]";

export function Stage({
  user,
  details,
  course,
  video,
  page,
  live,
  hasRecording,
}: {
  user: SessionUser;
  details: ClassDetails;
  course: Outline;
  video: EmbeddedVideo | null;
  /** The recording can only be watched there. */
  page: string | null;
  live: boolean;
  hasRecording: boolean;
}) {
  if (live || !hasRecording) {
    return <Waiting details={details} course={course} live={live} />;
  }
  if (page) {
    const place = details.video.videoType === "ZOOM" ? "Zoom" : "another page";
    return (
      <StagePanel
        title={`The recording is on ${place}`}
        text="It opens in a new tab."
      >
        <Button asChild size="lg" className="mt-5">
          <a href={page} target="_blank" rel="noopener noreferrer">
            Watch the recording
          </a>
        </Button>
      </StagePanel>
    );
  }
  return (
    <div className={cn(FRAME, video?.type === "DRIVE" ? LIGHT : DARK)}>
      {video ? (
        <VideoPlayer
          key={`${details.video.id}:${video.id}`}
          bare
          progressId={details.video.id}
          videoId={video.id}
          videoType={video.type}
        />
      ) : (
        <HlsVideoPlayer
          key={details.video.id}
          videoId={details.video.id}
          initialStatus={details.video.status}
          initialPlaylistUrl={details.video.hlsPlaylistUrl}
          initialThumbnailUrl={details.video.thumbnailUrl}
          initialDuration={details.video.duration}
          classTitle={classTitle(details.title)}
          classId={details.id}
          courseId={course.course.id}
          isStaff={false}
          viewerLabel={user.username}
        />
      )}
    </div>
  );
}

/** A live class, or a class whose recording is not there yet. */
function Waiting({
  details,
  course,
  live,
}: {
  details: ClassDetails;
  course: Outline;
  live: boolean;
}) {
  const { startTime, endTime, meetingUrl } = details;
  const status = live ? getLiveStatus(startTime, endTime) : "ended";
  const words = {
    live: {
      title: "The class is running",
      text: `Started at ${startTime ? timeOfDay(startTime) : ""}. It opens in a new tab.`,
    },
    upcoming: {
      title: startTime
        ? capital(`${dayName(startTime)}, ${timeOfDay(startTime)}`)
        : "The date is not set yet",
      text: endTime ? `Until ${timeOfDay(endTime)}.` : "",
    },
    ended: {
      title: "The recording is not up yet",
      text: `${course.teacher.name} adds it after the class.`,
    },
  }[status];

  return (
    <StagePanel title={words.title} text={words.text} live={status === "live"}>
      {status !== "ended" && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
          {meetingUrl && (
            <Button asChild size="lg">
              <a href={meetingUrl} target="_blank" rel="noopener noreferrer">
                {status === "live" ? "Join class" : "Open the link"}
              </a>
            </Button>
          )}
          <div className="text-muted-foreground text-small">
            <CopyLine name="ID" value={details.meetingId} />
            <CopyLine name="Passcode" value={details.meetingPasscode} />
          </div>
        </div>
      )}
    </StagePanel>
  );
}

/** Stands where the video would be. */
function StagePanel({
  title,
  text,
  live,
  children,
}: {
  title: string;
  text: string;
  live?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Panel className="flex flex-col items-center justify-center py-9 text-center max-md:mx-4 lg:aspect-video">
      {live && (
        <span className="bg-live rounded-chip mb-2.5 inline-flex h-6 items-center px-2.25 text-[0.8125rem] font-[550] text-white">
          Live
        </span>
      )}
      <h2 className="text-title mb-1.5 text-balance">{title}</h2>
      <p className="text-muted-foreground max-w-85">{text}</p>
      {children}
    </Panel>
  );
}

function CopyLine({ name, value }: { name: string; value: string | null }) {
  if (!value) return null;
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(value);
        toast.success(`${name} copied`);
      }}
      className="hover:text-foreground flex cursor-pointer items-center gap-1.5 py-0.5"
    >
      {name} {value}
      <Copy className="size-3.5" aria-label="Copy" />
    </button>
  );
}
