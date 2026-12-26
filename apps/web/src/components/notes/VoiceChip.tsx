"use client";

import { useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

import { useOptionalPlayer } from "@/components/player/context";
import { useFileAddress } from "@/hooks/use-file-address";
import { fromPeaks, type NoteFile } from "@/lib/note-files";
import { toast } from "@tutly/ui/toast";
import { cn, formatDurationSeconds } from "@tutly/utils";

/** Only one voice speaks at a time. */
let speaking: HTMLAudioElement | null = null;

/** Something to listen to in a note. It plays where it stands. */
export function VoiceChip({
  file: { fileId, name, peaks = "", seconds: length = 0 },
  canMove = false,
  className,
}: {
  file: NoteFile;
  /** One can go to another place in it. */
  canMove?: boolean;
  className?: string;
}) {
  const address = useFileAddress(fileId);
  const video = useOptionalPlayer();
  const audio = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [second, setSecond] = useState(0);
  const bars = useMemo(() => fromPeaks(peaks), [peaks]);
  const share = length > 0 ? Math.min(1, second / length) : 0;

  const play = async (element: HTMLAudioElement) => {
    speaking?.pause();
    speaking = element;
    video?.pause();
    if (!element.src) {
      // In the tap itself. A phone does not let it speak later otherwise.
      element.load();
      element.src = await address();
      element.currentTime = second;
    }
    await element.play();
  };
  const toggle = () => {
    const element = audio.current;
    if (!element || isLoading) return;
    if (isPlaying) return element.pause();
    setIsLoading(true);
    play(element)
      .catch((error: unknown) => {
        // The address may have ended, so the next try asks for a new one.
        element.removeAttribute("src");
        toast.failed("play it", error);
      })
      .finally(() => setIsLoading(false));
  };
  const moveTo = (next: number) => {
    setSecond(next);
    if (audio.current?.src) audio.current.currentTime = next;
  };
  const Icon = isPlaying ? Pause : Play;
  return (
    <span
      className={cn(
        "inline-flex h-11 max-w-full items-center gap-2.75 rounded-full bg-(--chip,var(--soft)) pr-4 pl-1.75",
        className,
      )}
    >
      <audio
        ref={audio}
        preload="none"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onTimeUpdate={(event) => setSecond(event.currentTarget.currentTime)}
        onEnded={() => setSecond(0)}
      />
      <button
        type="button"
        aria-label={`${isPlaying ? "Pause" : "Play"} ${name}`}
        aria-busy={isLoading}
        onClick={toggle}
        className="bg-primary text-primary-foreground relative grid size-8 shrink-0 cursor-pointer place-items-center rounded-full after:absolute after:-inset-1.5"
      >
        <Icon
          aria-hidden
          className={cn("size-3.75 fill-current", !isPlaying && "ml-0.5")}
        />
      </button>
      <span className="relative flex min-w-0 items-center gap-[2.5px]">
        {bars.length > 0 ? (
          bars.map((height, index) => (
            <span
              key={index}
              aria-hidden
              className={cn(
                "w-[2.5px] shrink-0 rounded-[2px] transition-colors",
                index / bars.length < share
                  ? "bg-foreground"
                  : "bg-muted-foreground",
                share > 0 && index / bars.length >= share && "opacity-45",
              )}
              style={{ height: 4 + Math.round(height * 15) }}
            />
          ))
        ) : (
          <span className="truncate text-[0.90625rem] font-[550]">{name}</span>
        )}
        {canMove && length > 0 && (
          <input
            type="range"
            aria-label={`Place in ${name}`}
            aria-valuetext={formatDurationSeconds(Math.floor(second))}
            min={0}
            max={length}
            step={1}
            value={Math.min(second, length)}
            onChange={(event) => moveTo(Number(event.target.value))}
            className="absolute inset-x-0 -inset-y-3 h-auto w-full cursor-pointer opacity-0"
          />
        )}
      </span>
      {length > 0 && (
        <span className="shrink-0 text-[0.875rem] font-[550] tabular-nums">
          {formatDurationSeconds(
            Math.floor(second > 0 && second < length ? second : length),
          )}
        </span>
      )}
    </span>
  );
}
