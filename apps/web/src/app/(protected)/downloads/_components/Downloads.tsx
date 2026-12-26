"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Play, X } from "lucide-react";

import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { isNative } from "@/lib/native";
import {
  listOfflineVideos,
  removeOfflineVideo,
  type OfflineVideoMeta,
} from "@/lib/offline-video";
import { plural } from "@/lib/plural";
import { onDay } from "@/lib/when";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@tutly/ui/alert-dialog";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Skeleton } from "@tutly/ui/skeleton";
import { toast } from "@tutly/ui/toast";
import { formatBytes, formatDurationSeconds } from "@tutly/utils";
import { classTitle } from "@tutly/utils/titles";

/** Recordings that are stored on this phone. */
export function Downloads() {
  // Only the phone knows, so there is nothing to show before.
  const [list, setList] = useState<OfflineVideoMeta[] | "BROWSER" | null>(null);
  const [toRemove, setToRemove] = useState<OfflineVideoMeta | null>(null);

  useEffect(() => {
    const read = async () =>
      isNative()
        ? await listOfflineVideos().catch((): OfflineVideoMeta[] => [])
        : ("BROWSER" as const);
    void read().then(setList);
  }, []);

  const remove = async ({ videoId }: OfflineVideoMeta) => {
    try {
      await removeOfflineVideo(videoId);
      setList((now) =>
        Array.isArray(now) ? now.filter((one) => one.videoId !== videoId) : now,
      );
      toast.deleted("video");
    } catch (error) {
      toast.failed("delete the video", error);
    }
  };

  return (
    <div className="mx-auto max-w-[73.5rem]">
      <PhoneTitle>Downloads</PhoneTitle>
      {list === null ? (
        <Skeleton aria-busy className="rounded-panel h-60" />
      ) : list === "BROWSER" ? (
        <EmptyPage thing="hourglass" title="Only in the app">
          In the Tutly app on your phone you can keep recordings and watch them
          without internet.
        </EmptyPage>
      ) : list.length === 0 ? (
        <EmptyPage
          thing="hourglass"
          title="Nothing downloaded yet"
          action={
            <Button asChild>
              <Link href="/courses">Open a class</Link>
            </Button>
          }
        >
          Classes that were uploaded to Tutly have a download button on the
          video. Those on YouTube, Drive and Zoom cannot be kept.
        </EmptyPage>
      ) : (
        <>
          <p className="text-muted-foreground mb-1">
            {plural(list.length, "video")},{" "}
            {formatBytes(list.reduce((sum, one) => sum + one.totalBytes, 0))} on
            this phone
          </p>
          <Rows>
            {list.map((one) => (
              <DownloadRow
                key={one.videoId}
                video={one}
                onRemove={() => setToRemove(one)}
              />
            ))}
          </Rows>
        </>
      )}
      <AlertDialog
        open={!!toRemove}
        onOpenChange={(isOpen) => !isOpen && setToRemove(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete it from this phone?</AlertDialogTitle>
            <AlertDialogDescription>
              {toRemove &&
                `This frees ${formatBytes(toRemove.totalBytes)}. The class stays in your course.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => toRemove && void remove(toRemove)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function DownloadRow({
  video: { videoId, classTitle: name, durationSec, totalBytes, downloadedAt },
  onRemove,
}: {
  video: OfflineVideoMeta;
  onRemove: () => void;
}) {
  const title = name ? classTitle(name) : "A class";
  return (
    <Row
      className="relative"
      lead={
        <RowMark>
          <Play aria-hidden className="translate-x-px fill-current" />
        </RowMark>
      }
      title={
        <Link
          href={`/downloads/play?videoId=${videoId}`}
          className="underline-offset-4 after:absolute after:inset-0 hover:underline"
        >
          {title}
        </Link>
      }
      facts={[
        ...(durationSec ? [formatDurationSeconds(durationSec)] : []),
        formatBytes(totalBytes),
        `Saved ${onDay(new Date(downloadedAt))}`,
      ]}
    >
      <button
        type="button"
        aria-label={`Delete ${title}`}
        onClick={onRemove}
        className="text-muted-foreground hover:bg-soft hover:text-foreground relative -mr-2.5 grid size-10 shrink-0 cursor-pointer place-items-center rounded-full"
      >
        <X className="size-4.5" aria-hidden />
      </button>
    </Row>
  );
}
