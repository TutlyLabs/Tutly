"use client";

import Link from "next/link";
import { Copy } from "lucide-react";

import {
  ClassPlayer,
  MarkAsDone,
  type EndOfClass,
} from "@/components/player/ClassPlayer";
import { getLiveStatus } from "@/lib/live-class";
import { capital, dayName, timeOfDay } from "@/lib/when";
import { uploads } from "@/lib/video-upload/uploads";
import { useUploadOf } from "@/lib/video-upload/use-uploads";
import { uploadShare, uploadWords } from "@/lib/video-upload/words";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Panel } from "@tutly/ui/panel";
import { Progress } from "@tutly/ui/progress";
import { toast } from "@tutly/ui/toast";
import { classTitle } from "@tutly/utils/titles";
import { recogniseLink } from "@tutly/utils/video-link";

import type { ClassDetails } from "./class-details";

const LIVE = (
  <span className="bg-live rounded-chip mb-2.5 inline-flex h-6 items-center px-2.25 text-[0.8125rem] font-[550] text-white">
    Live
  </span>
);

/** A stream on YouTube plays here, and its recording is the same video. */
const isOnYouTube = ({ video }: ClassDetails) =>
  video.videoType !== "HLS" &&
  recogniseLink(video.videoLink)?.kind === "YOUTUBE";

/** A live class that plays on this page now. */
export const runsHere = (details: ClassDetails) =>
  details.classType === "LIVE" &&
  isOnYouTube(details) &&
  getLiveStatus(details.startTime, details.endTime) === "live";

export function Stage({
  details,
  courseId,
  username,
  teacherName,
  editHref,
  isStudent,
  page,
  live,
  hasRecording,
  end,
  onChapters,
}: {
  details: ClassDetails;
  courseId: string;
  username: string;
  teacherName: string;
  /** Where to add the recording, for those who run the course. */
  editHref?: string;
  isStudent: boolean;
  /** The recording can only be watched there. */
  page: string | null;
  live: boolean;
  hasRecording: boolean;
  end: EndOfClass;
  onChapters: () => void;
}) {
  const { video, startTime } = details;
  const isUpload = video.videoType === "HLS";
  const link = recogniseLink(video.videoLink);
  const isStream = live && isOnYouTube(details);
  const isRunning = live && runsHere(details);

  if ((live && !isRunning) || !hasRecording) {
    return (
      <Waiting
        details={details}
        teacherName={teacherName}
        editHref={editHref}
        live={live}
        playsHere={isStream}
      />
    );
  }
  if (page) {
    return (
      <ElsewherePanel details={details} page={page} isStudent={isStudent} />
    );
  }
  if (isUpload && !video.hlsPlaylistUrl) {
    return (
      <Preparing
        details={details}
        teacherName={teacherName}
        editHref={editHref}
      />
    );
  }
  return (
    <ClassPlayer
      key={`${video.id}:${link?.url ?? video.hlsPlaylistUrl}`}
      classId={details.id}
      courseId={courseId}
      viewerLabel={username}
      video={video}
      title={classTitle(details.title)}
      end={end}
      live={
        isRunning && startTime
          ? { since: `Since ${timeOfDay(startTime)}` }
          : null
      }
      canMarkDone={isStudent}
      onChapters={onChapters}
      // On a phone it stays in sight while the page below scrolls.
      className="max-md:sticky max-md:top-[env(safe-area-inset-top)] max-md:z-20"
    />
  );
}

/** Zoom and other pages do not play inside Tutly. */
function ElsewherePanel({
  details,
  page,
  isStudent,
}: {
  details: ClassDetails;
  page: string;
  isStudent: boolean;
}) {
  const isZoom = recogniseLink(page)?.kind === "ZOOM_RECORDING";
  return (
    <StagePanel
      title={`The recording is on ${isZoom ? "Zoom" : "another page"}`}
      text="It opens in a new tab."
    >
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        <Button asChild size="lg">
          <a href={page} target="_blank" rel="noopener noreferrer">
            {isZoom ? "Watch on Zoom" : "Watch the recording"}
          </a>
        </Button>
        {isStudent && (
          <MarkAsDone classId={details.id} videoId={details.video.id} onPage />
        )}
      </div>
      {isZoom && (
        <div className="text-muted-foreground text-small mt-3">
          <CopyLine name="Passcode" value={details.meetingPasscode} />
        </div>
      )}
    </StagePanel>
  );
}

/** An upload on its way. The page changes by itself once it is ready. */
function Preparing({
  details: { id, video },
  teacherName,
  editHref,
}: {
  details: ClassDetails;
  teacherName: string;
  editHref?: string;
}) {
  const utils = api.useUtils();
  const { data } = api.videos.getStatus.useQuery(
    { videoId: video.id },
    {
      refetchInterval: (query) => {
        const status = query.state.data?.status ?? video.status;
        if (status === "READY") {
          void utils.classes.getClassDetails.invalidate({ id });
          // They say too whether there is a recording.
          void utils.staffCourses.page.invalidate();
          void utils.studentCourse.outline.invalidate();
        }
        return status === "READY" || status === "FAILED" ? false : 10_000;
      },
    },
  );
  const status = data?.status ?? video.status;
  const upload = useUploadOf(video.id);
  if (upload && upload.state !== "DONE") {
    const hasFailed = upload.state === "FAILED";
    return (
      <StagePanel
        title={
          hasFailed ? "The upload was interrupted" : "The video is uploading"
        }
        text={
          hasFailed
            ? "The file is still here, so one click is enough."
            : `${uploadWords(upload)}. Keep this tab open until it is uploaded.`
        }
      >
        {hasFailed ? (
          <Button
            size="lg"
            className="mt-5"
            onClick={() => uploads.retry(upload.id)}
          >
            Try again
          </Button>
        ) : (
          <Progress
            value={uploadShare(upload)}
            max={100}
            label="Uploaded"
            className="mt-5 w-64 max-w-full"
          />
        )}
      </StagePanel>
    );
  }
  if (status === "UPLOADING" && editHref) {
    return (
      <StagePanel
        title="The video is on its way"
        text="It is uploaded from another window. If that window was closed, add the video again."
      >
        <AddRecording href={editHref}>Add it again</AddRecording>
      </StagePanel>
    );
  }
  if (status === "FAILED") {
    return (
      <StagePanel
        title="The recording did not work out"
        text={
          editHref
            ? "Tutly could not read the file."
            : `${teacherName} has to add it again.`
        }
      >
        <AddRecording href={editHref}>Add it again</AddRecording>
      </StagePanel>
    );
  }
  const progress = data?.progress ?? 0;
  return (
    <StagePanel
      title="The recording is almost ready"
      text={
        progress > 0
          ? `${progress}% is done. It shows up here by itself.`
          : "It shows up here by itself."
      }
    />
  );
}

/** A live class, or a class whose recording is not there yet. */
function Waiting({
  details,
  teacherName,
  editHref,
  live,
  playsHere,
}: {
  details: ClassDetails;
  teacherName: string;
  editHref?: string;
  live: boolean;
  playsHere: boolean;
}) {
  const { startTime, endTime, meetingUrl } = details;
  const status = live ? getLiveStatus(startTime, endTime) : "ended";
  const until = endTime ? `Until ${timeOfDay(endTime)}.` : "";
  const words = {
    live: {
      title: "The class is running",
      text: `Since ${startTime ? timeOfDay(startTime) : ""}. It opens in a new tab.`,
    },
    upcoming: {
      title: startTime
        ? capital(`${dayName(startTime)}, ${timeOfDay(startTime)}`)
        : "The date is not set yet",
      text: playsHere ? `${until} It plays here.`.trim() : until,
    },
    ended: {
      title: "The recording is not up yet",
      text: editHref
        ? "Students see it here as soon as you add it."
        : `${teacherName} adds it after the class.`,
    },
  }[status];

  return (
    <StagePanel
      label={status === "live" && LIVE}
      title={words.title}
      text={words.text}
    >
      {status === "ended" && (
        <AddRecording href={editHref}>Add the recording</AddRecording>
      )}
      {status !== "ended" && !playsHere && (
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

function AddRecording({
  href,
  children,
}: {
  href: string | undefined;
  children: string;
}) {
  if (!href) return null;
  return (
    <Button asChild size="lg" className="mt-5">
      <Link href={href}>{children}</Link>
    </Button>
  );
}

/** Stands where the video would be. */
function StagePanel({
  label,
  title,
  text,
  children,
}: {
  label?: React.ReactNode;
  title: string;
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <Panel className="grid p-0! max-md:mx-4">
      {/* As high as a video with its bar, so that the page below stays put. */}
      <span
        aria-hidden
        className="mb-18.25 hidden aspect-video [grid-area:1/1] lg:block"
      />
      <div className="flex flex-col items-center justify-center px-5 py-9 text-center [grid-area:1/1]">
        {label}
        <h2 className="text-title mb-1.5 text-balance">{title}</h2>
        <p className="text-muted-foreground max-w-85">{text}</p>
        {children}
      </div>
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
        toast.copied(name);
      }}
      className="hover:text-foreground flex cursor-pointer items-center gap-1.5 py-0.5"
    >
      {name} <b className="text-foreground font-semibold">{value}</b>
      <Copy className="size-3.5" aria-label="Copy" />
    </button>
  );
}
