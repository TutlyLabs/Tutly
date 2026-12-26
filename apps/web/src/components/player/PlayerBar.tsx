"use client";

import { useMemo, useState } from "react";
import {
  Captions,
  CaptionsOff,
  ChevronUp,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";

import { cn, formatDurationSeconds } from "@tutly/utils";
import { chapterAt, chapterParts, type Chapter } from "@tutly/utils/chapters";

import { usePlayer, usePlayerState } from "./context";
import { SPEEDS } from "./player-store";
import { SeekBar } from "./SeekBar";

const ICON_BUTTON =
  "relative grid shrink-0 cursor-pointer place-items-center rounded-md outline-none after:absolute after:-inset-2.5 hover:text-white/75 focus-visible:ring-2 focus-visible:ring-white/80";

export interface PlayerBarProps {
  chapters: readonly Chapter[];
  /** Where the student stopped the last time. */
  resumeAtSec?: number | null;
  /** The words may not stand on the picture, so "Resume" is in the bar. */
  resumeInBar?: boolean;
  /** Runs now: there is nothing to go to. */
  live?: { since: string } | null;
  /** Stands in the bar when the class is over. */
  end?: React.ReactNode;
  isFull: boolean;
  onFull: () => void;
  /** On a phone, the name of the chapter opens the list. */
  onChapters?: () => void;
}

/** Everything to control the video. It always stands under the picture. */
export function PlayerBar({
  chapters,
  resumeAtSec,
  resumeInBar,
  live,
  end,
  isFull,
  onFull,
  onChapters,
}: PlayerBarProps) {
  const player = usePlayer();
  const isReady = usePlayerState((state) => state.isReady);
  const isPlaying = usePlayerState((state) => state.isPlaying);
  const hasStarted = usePlayerState((state) => state.hasStarted);
  const hasEnded = usePlayerState((state) => state.hasEnded);
  const lengthSec = usePlayerState((state) => state.lengthSec);
  const speed = usePlayerState((state) => state.speed);
  const captionsOn = usePlayerState((state) => state.captionsOn);
  const [pointed, setPointed] = useState<{
    second: number;
    isTouch: boolean;
  } | null>(null);
  const [choosesSpeed, setChoosesSpeed] = useState(false);
  const parts = useMemo(
    () => chapterParts(chapters, lengthSec),
    [chapters, lengthSec],
  );
  const showsResume = resumeInBar && !hasStarted && !!resumeAtSec;
  const PlayIcon = isPlaying ? Pause : Play;

  return (
    <div className="flex-1 px-4 pt-3 pb-2.25 text-[0.875rem] md:px-5 md:pt-3.5 md:pb-3">
      {live ? (
        <div className="h-2.25 py-0.5">
          <span className="block h-1.25 rounded-[3px] bg-white" />
        </div>
      ) : (
        <SeekBar
          parts={parts}
          chapters={chapters}
          pointedSec={pointed?.second ?? null}
          onPoint={(second, isTouch) =>
            setPointed(second === null ? null : { second, isTouch })
          }
        />
      )}
      <div className="mt-1.75 flex h-8.5 items-center gap-3.5 md:mt-2 md:gap-4">
        {showsResume ? (
          <button
            type="button"
            disabled={!isReady}
            onClick={player.play}
            className="flex h-8.5 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-white pr-3.75 pl-3.25 font-semibold whitespace-nowrap text-[#17181c] disabled:opacity-60"
          >
            <Play className="size-3.75 fill-current" aria-hidden />
            Resume at {formatDurationSeconds(resumeAtSec)}
          </button>
        ) : (
          <button
            type="button"
            aria-label={isPlaying ? "Pause" : "Play"}
            disabled={!isReady}
            onClick={player.toggle}
            className={cn(ICON_BUTTON, "disabled:opacity-50")}
          >
            <PlayIcon className="size-5 fill-current" aria-hidden />
          </button>
        )}
        {!live && (
          <button
            type="button"
            aria-label="Back 10 seconds"
            onClick={() => player.skip(-10)}
            className={cn(ICON_BUTTON, "max-md:hidden")}
          >
            <RotateCcw className="size-4.5" aria-hidden />
          </button>
        )}
        <Volume />
        {live ? (
          <>
            <span className="bg-live rounded-chip inline-flex h-6 items-center px-2.25 text-[0.8125rem] font-[550] text-white">
              Live
            </span>
            <span className="min-w-0 flex-1 truncate text-[#c4c4c4]">
              {live.since}
            </span>
          </>
        ) : choosesSpeed ? (
          <SpeedChoice
            onChoose={(next) => {
              if (next) player.setSpeed(next);
              setChoosesSpeed(false);
            }}
          />
        ) : hasEnded && end ? (
          <div className="flex min-w-0 flex-1 items-center gap-3">{end}</div>
        ) : (
          <TimeAndName
            chapters={chapters}
            pointed={pointed}
            isQuiet={!!showsResume}
            onChapters={onChapters}
          />
        )}
        {!live && !choosesSpeed && (
          <button
            type="button"
            aria-label={`Speed, now ${speed} times`}
            onClick={() => setChoosesSpeed(true)}
            className={cn(ICON_BUTTON, "font-semibold tabular-nums")}
          >
            {speed}×
          </button>
        )}
        {captionsOn !== null && (
          <button
            type="button"
            aria-label="Captions"
            aria-pressed={captionsOn}
            onClick={player.toggleCaptions}
            className={ICON_BUTTON}
          >
            {captionsOn ? (
              <Captions className="size-5" aria-hidden />
            ) : (
              <CaptionsOff className="size-5" aria-hidden />
            )}
          </button>
        )}
        {isReady && player.can("openSmallWindow") && (
          <button
            type="button"
            aria-label="Small window"
            onClick={player.openSmallWindow}
            className={cn(ICON_BUTTON, "max-md:hidden")}
          >
            <PictureInPicture2 className="size-4.75" aria-hidden />
          </button>
        )}
        <button
          type="button"
          aria-label={isFull ? "Leave full screen" : "Full screen"}
          onClick={onFull}
          className={ICON_BUTTON}
        >
          {isFull ? (
            <Minimize className="size-4.75" aria-hidden />
          ) : (
            <Maximize className="size-4.75" aria-hidden />
          )}
        </button>
      </div>
    </div>
  );
}

/** Apart from the bar, because it changes four times a second. */
function TimeAndName({
  chapters,
  pointed,
  isQuiet,
  onChapters,
}: {
  chapters: readonly Chapter[];
  pointed: { second: number; isTouch: boolean } | null;
  isQuiet: boolean;
  onChapters?: () => void;
}) {
  const lengthSec = usePlayerState((state) => state.lengthSec);
  const second = usePlayerState((state) => Math.floor(state.positionSec));
  const isHeld = usePlayerState((state) => state.isHeld && !state.isPlaying);
  const name =
    isHeld && !pointed
      ? undefined
      : chapterAt(chapters, pointed?.second ?? second)?.title;
  return (
    <>
      <span
        className={cn(
          "whitespace-nowrap tabular-nums",
          isQuiet && "max-md:hidden",
        )}
      >
        {formatDurationSeconds(pointed?.isTouch ? pointed.second : second)}
        {lengthSec > 0 && (
          <span className={cn(!pointed?.isTouch && "max-md:hidden")}>
            {" / "}
            {formatDurationSeconds(lengthSec)}
          </span>
        )}
      </span>
      <span
        className={cn(
          "flex min-w-0 flex-1 items-center gap-1 text-[#c4c4c4] md:gap-2",
          pointed && "text-white",
          isQuiet && "max-md:invisible",
        )}
      >
        {pointed && !pointed.isTouch && (
          <b className="font-semibold tabular-nums">
            {formatDurationSeconds(pointed.second)}
          </b>
        )}
        {isHeld && !pointed && (
          <span className="truncate">Waits while you speak</span>
        )}
        {name && <span className="truncate max-md:hidden">{name}</span>}
        {name && (
          <button
            type="button"
            onClick={onChapters}
            className="flex min-w-0 cursor-pointer items-center gap-1 py-2 md:hidden"
          >
            <span className="truncate">{name}</span>
            <ChevronUp className="size-4 shrink-0" aria-label="All chapters" />
          </button>
        )}
      </span>
    </>
  );
}

/** In the bar, because a menu would open over the picture. */
function SpeedChoice({
  onChoose,
}: {
  onChoose: (speed: number | null) => void;
}) {
  const speed = usePlayerState((state) => state.speed);
  return (
    <div
      role="radiogroup"
      aria-label="Speed"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onChoose(null);
      }}
      className="flex min-w-0 flex-1 items-center justify-end gap-0.5 md:gap-1"
    >
      {SPEEDS.map((item) => (
        <button
          key={item}
          type="button"
          role="radio"
          aria-checked={item === speed}
          autoFocus={item === speed}
          onClick={() => onChoose(item)}
          className={cn(
            "h-7.5 min-w-0 cursor-pointer rounded-full px-2 font-medium tabular-nums hover:bg-white/14 md:px-2.5",
            item === speed &&
              "bg-white font-semibold text-[#17181c]! hover:bg-white",
          )}
        >
          {item}×
        </button>
      ))}
    </div>
  );
}

function Volume() {
  const player = usePlayer();
  const volume = usePlayerState((state) => state.volume);
  const isMuted = usePlayerState((state) => state.isMuted);
  const shown = isMuted ? 0 : volume;
  const Icon = shown === 0 ? VolumeX : Volume2;
  return (
    <span className="group/volume flex items-center max-md:hidden">
      <button
        type="button"
        aria-label={isMuted ? "Sound on" : "Sound off"}
        onClick={player.toggleMuted}
        className={ICON_BUTTON}
      >
        <Icon className="size-5" aria-hidden />
      </button>
      <input
        type="range"
        aria-label="Volume"
        min={0}
        max={1}
        step={0.05}
        value={shown}
        onChange={(event) => player.setVolume(Number(event.target.value))}
        className="ml-0 h-1 w-0 cursor-pointer accent-white opacity-0 transition-[width,margin,opacity] duration-150 group-focus-within/volume:ml-3 group-focus-within/volume:w-18 group-focus-within/volume:opacity-100 group-hover/volume:ml-3 group-hover/volume:w-18 group-hover/volume:opacity-100"
      />
    </span>
  );
}
