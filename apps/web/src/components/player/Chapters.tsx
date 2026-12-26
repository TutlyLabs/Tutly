"use client";

import { Check } from "lucide-react";

import { api } from "@/trpc/react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { cn, formatDurationSeconds } from "@tutly/utils";
import { chapterParts, isSeen } from "@tutly/utils/chapters";

import type { ClassVideo } from "./ClassPlayer";
import { usePlayer, usePlayerState } from "./context";

const minutes = (from: number, until: number) =>
  `${Math.max(1, Math.round((until - from) / 60))} min`;

function ChapterRows({
  video,
  onChosen,
}: {
  video: ClassVideo;
  onChosen?: () => void;
}) {
  const player = usePlayer();
  const known = usePlayerState((state) => state.lengthSec);
  const position = usePlayerState((state) => Math.floor(state.positionSec));
  const hasStarted = usePlayerState((state) => state.hasStarted);
  const { data: progress } = api.videos.getProgress.useQuery(
    { videoId: video.id },
    { enabled: video.can.resume },
  );
  const { chapters, can } = video;
  const lengthSec = known || (video.duration ?? 0);
  // Without a length the last chapter has no end.
  const parts = chapterParts(chapters, lengthSec || Infinity);
  // Drive says nothing about the place, except where we sent it.
  const knowsPlace = can.resume ? hasStarted || position > 0 : position > 0;

  return (
    <Rows>
      {parts
        .filter((part) => part.title !== null)
        .map(({ from, until, title }) => {
          const isCurrent = knowsPlace && position >= from && position < until;
          const isDone =
            !isCurrent &&
            Number.isFinite(until) &&
            isSeen({ from, until }, progress?.watched ?? []);
          const time = formatDurationSeconds(from);
          const chip =
            "w-15.5 shrink-0 rounded-chip py-1 text-center text-[0.875rem] font-semibold tabular-nums";
          const words = (
            <>
              <span className="text-item min-w-0 flex-1">{title}</span>
              {isDone && (
                <Check
                  className="text-muted-foreground size-4.25 shrink-0"
                  aria-label="Watched"
                />
              )}
              {Number.isFinite(until) && (
                <span
                  className={cn(
                    "text-muted-foreground w-12 shrink-0 text-right text-[0.875rem]",
                    isDone && "max-md:hidden",
                  )}
                >
                  {minutes(from, until)}
                </span>
              )}
            </>
          );
          const row = "flex w-full items-center gap-3.5 py-3 text-left";
          return (
            <li key={from}>
              {can.jumpToChapter ? (
                <button
                  type="button"
                  aria-current={isCurrent ? "true" : undefined}
                  onClick={() => {
                    player.jumpTo(from);
                    onChosen?.();
                  }}
                  className={cn(row, "group cursor-pointer rounded-lg")}
                >
                  <time
                    className={cn(
                      chip,
                      isCurrent
                        ? "bg-primary text-primary-foreground"
                        : "bg-soft group-hover:bg-track",
                    )}
                  >
                    {time}
                  </time>
                  {words}
                </button>
              ) : (
                <div className={row}>
                  <time className="text-muted-foreground w-12 shrink-0 text-[0.875rem] font-medium tabular-nums">
                    {time}
                  </time>
                  {words}
                </div>
              )}
            </li>
          );
        })}
    </Rows>
  );
}

export function Chapters({
  video,
  className,
}: {
  video: ClassVideo;
  className?: string;
}) {
  if (video.chapters.length === 0) return null;
  // Drive loads again at the chosen time and waits for a click.
  const isLoadedAgain = video.can.jumpToChapter && !video.can.resume;
  return (
    <Section
      title="In this class"
      className={className}
      aside={
        isLoadedAgain && (
          <span className="text-muted-foreground text-small">
            Choose a time, then press play
          </span>
        )
      }
    >
      <ChapterRows video={video} />
    </Section>
  );
}

/** From the bottom on a phone, below the video that stays in sight. */
export function ChapterSheet({
  video,
  isOpen,
  onOpenChange,
}: {
  video: ClassVideo;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}) {
  return (
    // Not modal: a modal one would lay a shade over the video.
    <Dialog open={isOpen} onOpenChange={onOpenChange} modal={false}>
      <DialogContent
        // Without a ring around the first chapter, at the one that plays.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const sheet = event.currentTarget as HTMLElement;
          sheet.focus({ preventScroll: true });
          sheet
            .querySelector("[aria-current]")
            ?.scrollIntoView({ block: "center" });
        }}
        className="shadow-float border-line top-auto bottom-0 max-h-[55dvh] translate-y-0 overflow-y-auto rounded-b-none pb-[calc(env(safe-area-inset-bottom)+1.5rem)] outline-none md:hidden"
      >
        <DialogHeader>
          <DialogTitle>In this class</DialogTitle>
          <DialogDescription className="sr-only">
            Choose a chapter to go there
          </DialogDescription>
        </DialogHeader>
        <ChapterRows video={video} onChosen={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
