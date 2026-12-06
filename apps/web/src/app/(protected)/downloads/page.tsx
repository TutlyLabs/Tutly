"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock, PlayCircle, Smartphone, Trash2, WifiOff } from "lucide-react";
import { toast } from "sonner";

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
import { Badge } from "@tutly/ui/badge";
import { Button, buttonVariants } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";
import { Skeleton } from "@tutly/ui/skeleton";
import { dayjs, formatBytes, formatDurationSeconds } from "@tutly/utils";

import { isNative } from "@/lib/native";
import {
  listOfflineVideos,
  removeOfflineVideo,
  type OfflineVideoMeta,
} from "@/lib/offline-video";

export default function DownloadsPage() {
  const [native, setNative] = useState(false);
  const [items, setItems] = useState<OfflineVideoMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirm, setConfirm] = useState<OfflineVideoMeta | null>(null);

  useEffect(() => {
    setNative(isNative());
    void (async () => {
      const list = await listOfflineVideos();
      setItems(list);
      setLoading(false);
    })();
  }, []);

  const totalBytes = items.reduce((sum, i) => sum + i.totalBytes, 0);

  const removeOne = async (videoId: string) => {
    await removeOfflineVideo(videoId);
    setItems((prev) => prev.filter((i) => i.videoId !== videoId));
    setConfirm(null);
    toast.success("Removed offline copy");
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Downloads"
        description="Class videos saved on this device for offline viewing."
        actions={
          items.length > 0 ? (
            <Badge variant="secondary" className="tabular-nums">
              {items.length} saved · {formatBytes(totalBytes)}
            </Badge>
          ) : undefined
        }
      />

      {!native ? (
        <EmptyHint
          icon={<Smartphone />}
          title="Available on the mobile app"
          message="Open Tutly on iOS or Android to save classes for offline viewing."
        />
      ) : loading ? (
        <ul className="bg-card divide-y rounded-xl border shadow-xs">
          {[0, 1, 2].map((i) => (
            <li key={i} className="flex items-center gap-3 px-4 py-3">
              <Skeleton className="h-12 w-20 rounded-md" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
              <Skeleton className="h-8 w-16 rounded-md" />
            </li>
          ))}
        </ul>
      ) : items.length === 0 ? (
        <EmptyHint
          icon={<WifiOff />}
          title="No offline videos yet"
          message="Open a class with an uploaded video and tap Save offline to download it for later."
          action={
            <Button asChild size="sm" variant="outline">
              <Link href="/courses">Go to courses</Link>
            </Button>
          }
        />
      ) : (
        <ul className="bg-card divide-y overflow-hidden rounded-xl border shadow-xs">
          {items.map((item) => (
            <DownloadRow
              key={item.videoId}
              item={item}
              onRemove={() => setConfirm(item)}
            />
          ))}
        </ul>
      )}

      <AlertDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
      >
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove offline copy?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm
                ? `Frees up ${formatBytes(confirm.totalBytes)} on your device. You can re-download whenever you're back online.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => confirm && removeOne(confirm.videoId)}
              className={buttonVariants({ variant: "destructive" })}
            >
              <Trash2 />
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function DownloadRow({
  item,
  onRemove,
}: {
  item: OfflineVideoMeta;
  onRemove: () => void;
}) {
  const playHref = `/downloads/play?videoId=${item.videoId}`;
  const courseLine = item.courseId ? "Tutly course" : null; // course title not in meta yet

  return (
    <li className="hover:bg-muted/60 flex items-start gap-3 px-4 py-3 transition-colors sm:items-center sm:px-5">
      <Link
        href={playHref}
        aria-label={`Play ${item.classTitle ?? "class video"}`}
        className="bg-muted relative flex h-12 w-20 shrink-0 items-center justify-center overflow-hidden rounded-md border sm:h-14 sm:w-24"
      >
        {item.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.thumbnailUrl}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : (
          <PlayCircle className="text-muted-foreground size-5" />
        )}
      </Link>

      <div className="min-w-0 flex-1">
        {courseLine && (
          <p className="text-muted-foreground truncate text-xs">{courseLine}</p>
        )}
        <Link
          href={playHref}
          className="text-foreground block truncate text-sm font-medium underline-offset-4 hover:underline"
        >
          {item.classTitle ?? "Class video"}
        </Link>
        <p className="text-muted-foreground mt-0.5 flex flex-wrap items-center text-xs tabular-nums">
          <Clock className="mr-1 size-3.5" />
          <span>Saved {dayjs(item.downloadedAt).fromNow()}</span>
          <Dot />
          <span className="font-mono">{formatBytes(item.totalBytes)}</span>
          {item.durationSec ? (
            <>
              <Dot />
              <span className="font-mono">
                {formatDurationSeconds(item.durationSec)}
              </span>
            </>
          ) : null}
          <Dot />
          <span className="font-mono">{item.rendition || "720p"}</span>
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-1 self-start sm:self-center">
        <Button asChild variant="outline" size="sm">
          <Link href={playHref}>
            <PlayCircle />
            Play
          </Link>
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={onRemove}
          className="text-muted-foreground hover:bg-destructive/12 hover:text-destructive size-8"
          aria-label="Remove offline copy"
        >
          <Trash2 />
        </Button>
      </div>
    </li>
  );
}

function Dot() {
  return (
    <span aria-hidden className="text-muted-foreground/60 mx-1.5 select-none">
      ·
    </span>
  );
}

function EmptyHint({
  icon,
  title,
  message,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  message: string;
  action?: React.ReactNode;
}) {
  return (
    <Card>
      <EmptyState
        icon={icon}
        title={title}
        description={message}
        action={action}
      />
    </Card>
  );
}
